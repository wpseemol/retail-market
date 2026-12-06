import { Router } from "express";
import { z } from "zod";
import type { Prisma, UserRole, UserStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { revalidateFrontend } from "../lib/revalidate.js";
import { toPublicUser, userWithAvatarInclude } from "../lib/user.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { parseBigIntId } from "../utils/ids.js";
import { findUnsafeInputReason, phoneField } from "../validators/customerAuth.js";
import { hashPassword } from "../lib/password.js";
import { rateLimit } from "../lib/rateLimit.js";
import { reauthMethodFor, verifySuperAdminReauth } from "../lib/superAdminReauth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const dashboardUsersRouter = Router();

dashboardUsersRouter.use(requireAuth, requireRoles("super_admin"));

function withSafeInput(schema: z.ZodString) {
  return schema.superRefine((value, ctx) => {
    const reason = findUnsafeInputReason(value);
    if (reason) ctx.addIssue({ code: "custom", message: reason });
  });
}

const ALL_ROLES: UserRole[] = [
  "super_admin",
  "admin",
  "moderator",
  "vendor",
  "customer",
];

const ALL_STATUSES: UserStatus[] = [
  "active",
  "inactive",
  "pending",
  "suspended",
  "banned",
];

const safeQueryText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .superRefine((value, ctx) => {
      const reason = findUnsafeInputReason(value);
      if (reason) ctx.addIssue({ code: "custom", message: reason });
    });

const listQuerySchema = z.object({
  q: safeQueryText(120).optional(),
  role: z.enum(ALL_ROLES as [UserRole, ...UserRole[]]).optional(),
  /** Comma-separated roles, e.g. `super_admin,admin,moderator,vendor`. */
  roles: safeQueryText(120).optional(),
  status: z.enum(ALL_STATUSES as [UserStatus, ...UserStatus[]]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const updateUserSchema = z.object({
  first_name: withSafeInput(z.string().trim().min(1).max(100)).optional(),
  last_name: withSafeInput(z.string().trim().min(1).max(100)).optional(),
  username: withSafeInput(
    z
      .string()
      .trim()
      .min(3)
      .max(50)
      .regex(
        /^[a-zA-Z0-9._-]+$/,
        "Username may only contain letters, numbers, dots, underscores, and hyphens",
      ),
  )
    .optional()
    .transform((value) => value?.toLowerCase()),
  phone: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value, ctx) => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const trimmed = value.trim();
      if (!trimmed) return null;
      const reason = findUnsafeInputReason(trimmed);
      if (reason) {
        ctx.addIssue({ code: "custom", message: reason });
        return z.NEVER;
      }
      if (trimmed.length > 30) {
        ctx.addIssue({
          code: "custom",
          message: "Phone must be at most 30 characters",
        });
        return z.NEVER;
      }
      return trimmed;
    }),
  email: withSafeInput(z.string().trim().email().max(255))
    .optional()
    .transform((value) => value?.toLowerCase()),
  role: z.enum(ALL_ROLES as [UserRole, ...UserRole[]]).optional(),
  status: z.enum(ALL_STATUSES as [UserStatus, ...UserStatus[]]).optional(),
});

const restrictSchema = z.object({
  status: z.enum(["inactive", "suspended", "banned"]),
  reason: withSafeInput(z.string().trim().min(3).max(500)).optional(),
});

/** Proof of identity for verify-without-OTP actions: authenticator code when 2FA is on, else login password. */
const reauthSchema = z
  .object({
    password: withSafeInput(z.string().min(1).max(128)).optional(),
    code: withSafeInput(z.string().trim().min(6).max(64)).optional(),
  })
  .strict();

const createUserSchema = z
  .object({
    first_name: withSafeInput(z.string().trim().min(1).max(100)),
    last_name: withSafeInput(z.string().trim().min(1).max(100)),
    email: withSafeInput(z.string().trim().email().max(255)).transform((v) => v.toLowerCase()),
    phone: z
      .union([z.literal(""), phoneField])
      .optional()
      .transform((value) => value || undefined),
    username: z
      .union([
        z.literal(""),
        withSafeInput(
          z
            .string()
            .trim()
            .min(3)
            .max(50)
            .regex(/^[a-zA-Z0-9._-]+$/, "Username may only contain letters, numbers, dots, underscores, and hyphens"),
        ),
      ])
      .optional()
      .transform((value) => (value ? value.toLowerCase() : undefined)),
    password: withSafeInput(z.string().min(8).max(128)),
    role: z.enum(ALL_ROLES as [UserRole, ...UserRole[]]),
    status: z.enum(["active", "inactive"]).default("active"),
    reauth: reauthSchema,
  })
  .strict();

const verifyUserSchema = z
  .object({
    email: z.boolean().optional(),
    phone: z.boolean().optional(),
    reauth: reauthSchema,
  })
  .strict()
  .refine((value) => value.email || value.phone, { message: "Choose email, phone or both to verify" });

/** Throttle every confirm attempt so a stolen session cannot guess the password / code. */
const reauthLimiter = rateLimit({
  name: "USER_ADMIN_REAUTH",
  max: 20,
  windowMs: 15 * 60 * 1000,
  message: "Too many confirmation attempts. Please wait a few minutes.",
  key: (req) => req.auth?.userId.toString() ?? "anon",
});

async function revokeUserSessions(userId: bigint) {
  await prisma.userSession.updateMany({
    where: { user_id: userId, is_revoked: false },
    data: {
      is_revoked: true,
      revoked_at: new Date(),
    },
  });
}

function parseUserId(raw: string) {
  return parseBigIntId(raw);
}

/** Which proof the signed-in super admin must give (UI picks the right field). */
dashboardUsersRouter.get(
  "/reauth-method",
  asyncHandler(async (req, res) => {
    return res.json({ method: await reauthMethodFor(req.auth!.userId) });
  }),
);

/**
 * Create an account. Email (and phone, when given) are marked verified straight away — no OTP.
 * Needs the super admin's authenticator code (2FA on) or login password (2FA off).
 */
dashboardUsersRouter.post(
  "/",
  reauthLimiter,
  asyncHandler(async (req, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message ?? "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    const data = parsed.data;

    const proof = await verifySuperAdminReauth(req.auth!.userId, data.reauth);
    if (!proof.ok) {
      return res.status(proof.status).json({ message: proof.message, code: proof.code, method: proof.method });
    }

    const clash = await prisma.user.findFirst({
      where: {
        deleted_at: null,
        OR: [
          { email: data.email },
          ...(data.phone ? [{ phone: data.phone }] : []),
          ...(data.username ? [{ username: data.username }] : []),
        ],
      },
      select: { email: true, phone: true, username: true },
    });
    if (clash) {
      const field = clash.email === data.email ? "Email" : clash.phone === data.phone ? "Phone" : "Username";
      return res.status(409).json({ message: `${field} already in use`, code: "USER_EXISTS" });
    }

    const now = new Date();
    const user = await prisma.user.create({
      data: {
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        phone: data.phone ?? null,
        username: data.username ?? null,
        password: await hashPassword(data.password),
        role: data.role,
        status: data.status,
        email_verified_at: now,
        phone_verified_at: data.phone ? now : null,
      },
      include: userWithAvatarInclude,
    });

    console.info(
      `[audit] super_admin ${req.auth!.userId} created user ${user.id} (${user.role}) with email${data.phone ? " + phone" : ""} pre-verified`,
    );
    return res.status(201).json({
      message: "User created. Email" + (data.phone ? " and phone are" : " is") + " already verified.",
      user: toPublicUser(user),
    });
  }),
);

/** Mark a user's email and/or phone verified without sending a code. Same proof as create. */
dashboardUsersRouter.post(
  "/:id/verify",
  reauthLimiter,
  asyncHandler(async (req, res) => {
    const userId = parseUserId(String(req.params.id));
    if (!userId) {
      return res.status(400).json({ message: "Invalid user id" });
    }
    const parsed = verifyUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: parsed.error.issues[0]?.message ?? "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const proof = await verifySuperAdminReauth(req.auth!.userId, parsed.data.reauth);
    if (!proof.ok) {
      return res.status(proof.status).json({ message: proof.message, code: proof.code, method: proof.method });
    }

    const existing = await prisma.user.findFirst({ where: { id: userId, deleted_at: null } });
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }
    if (parsed.data.phone && !existing.phone) {
      return res.status(400).json({
        message: "This user has no phone number to verify. Add one first.",
        code: "NO_PHONE",
      });
    }

    const now = new Date();
    const channels: Array<"email" | "phone"> = [
      ...(parsed.data.email ? (["email"] as const) : []),
      ...(parsed.data.phone ? (["phone"] as const) : []),
    ];
    const [user] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: {
          ...(parsed.data.email && !existing.email_verified_at ? { email_verified_at: now } : {}),
          ...(parsed.data.phone && !existing.phone_verified_at ? { phone_verified_at: now } : {}),
        },
        include: userWithAvatarInclude,
      }),
      // Codes already sent are no longer needed.
      prisma.verificationCode.updateMany({
        where: {
          user_id: userId,
          channel: { in: channels.map((c) => (c === "email" ? ("email" as const) : ("sms" as const))) },
          consumed_at: null,
        },
        data: { consumed_at: now },
      }),
    ]);

    console.info(
      `[audit] super_admin ${req.auth!.userId} verified ${channels.join(" + ")} of user ${userId} without OTP`,
    );
    return res.json({
      message: `${channels.map((c) => (c === "email" ? "Email" : "Phone")).join(" and ")} marked as verified`,
      user: toPublicUser(user),
    });
  }),
);

dashboardUsersRouter.get("/", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { q, role, roles, status, page, limit } = parsed.data;
  const where: Prisma.UserWhereInput = {
    deleted_at: null,
  };

  if (roles) {
    const list = roles
      .split(",")
      .map((item) => item.trim())
      .filter((item): item is UserRole =>
        (ALL_ROLES as string[]).includes(item),
      );
    if (list.length > 0) {
      where.role = { in: list };
    }
  } else if (role) {
    where.role = role;
  }
  if (status) where.status = status;
  if (q) {
    where.OR = [
      { email: { contains: q } },
      { username: { contains: q } },
      { phone: { contains: q } },
      { first_name: { contains: q } },
      { last_name: { contains: q } },
    ];
  }

  const skip = (page - 1) * limit;
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: userWithAvatarInclude,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip,
      take: limit,
    }),
  ]);

  return res.json({
    users: rows.map(toPublicUser),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

dashboardUsersRouter.get("/:id", async (req, res) => {
  const userId = parseUserId(String(req.params.id));
  if (!userId) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const user = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
    include: userWithAvatarInclude,
  });

  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }

  return res.json({ user: toPublicUser(user) });
});

dashboardUsersRouter.patch("/:id", async (req, res) => {
  const userId = parseUserId(String(req.params.id));
  if (!userId) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const data = parsed.data;
  if (Object.keys(data).length === 0) {
    return res.status(400).json({ message: "At least one field is required" });
  }

  const existing = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
  });
  if (!existing) {
    return res.status(404).json({ message: "User not found" });
  }

  const actorId = req.auth!.userId;

  // Protect other super admins from role/status demotion by peers.
  if (
    existing.role === "super_admin" &&
    existing.id !== actorId &&
    (data.role !== undefined || data.status !== undefined)
  ) {
    return res.status(403).json({
      message: "You cannot change another super admin's role or status",
    });
  }

  if (existing.id === actorId && data.role && data.role !== "super_admin") {
    return res.status(400).json({
      message: "You cannot remove your own super admin role",
    });
  }

  if (
    existing.id === actorId &&
    data.status &&
    data.status !== "active"
  ) {
    return res.status(400).json({
      message: "You cannot restrict your own account",
    });
  }

  if (data.username) {
    const taken = await prisma.user.findFirst({
      where: {
        username: data.username,
        deleted_at: null,
        NOT: { id: userId },
      },
    });
    if (taken) {
      return res.status(409).json({ message: "Username already in use" });
    }
  }

  if (data.email) {
    const taken = await prisma.user.findFirst({
      where: {
        email: data.email,
        deleted_at: null,
        NOT: { id: userId },
      },
    });
    if (taken) {
      return res.status(409).json({ message: "Email already in use" });
    }
  }

  if (data.phone) {
    const taken = await prisma.user.findFirst({
      where: {
        phone: data.phone,
        deleted_at: null,
        NOT: { id: userId },
      },
    });
    if (taken) {
      return res.status(409).json({ message: "Phone already in use" });
    }
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      first_name: data.first_name,
      last_name: data.last_name,
      username: data.username,
      phone: data.phone === undefined ? undefined : data.phone,
      email: data.email,
      role: data.role,
      status: data.status,
    },
    include: userWithAvatarInclude,
  });

  if (data.status && data.status !== "active") {
    await revokeUserSessions(userId);
  }

  return res.json({
    message: "User updated",
    user: toPublicUser(user),
  });
});

/** Restrict / block: inactive, suspended, or banned (full block). */
dashboardUsersRouter.post("/:id/restrict", async (req, res) => {
  const userId = parseUserId(String(req.params.id));
  if (!userId) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const parsed = restrictSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message ?? "Validation failed",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const existing = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
  });
  if (!existing) {
    return res.status(404).json({ message: "User not found" });
  }

  if (existing.id === req.auth!.userId) {
    return res.status(400).json({ message: "You cannot restrict your own account" });
  }

  if (existing.role === "super_admin") {
    return res.status(403).json({
      message: "You cannot restrict another super admin",
    });
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { status: parsed.data.status },
    include: userWithAvatarInclude,
  });

  await revokeUserSessions(userId);

  return res.json({
    message:
      parsed.data.status === "banned"
        ? "User completely blocked"
        : `User marked as ${parsed.data.status}`,
    reason: parsed.data.reason ?? null,
    user: toPublicUser(user),
  });
});

dashboardUsersRouter.post("/:id/unblock", async (req, res) => {
  const userId = parseUserId(String(req.params.id));
  if (!userId) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const existing = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
  });
  if (!existing) {
    return res.status(404).json({ message: "User not found" });
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: { status: "active" },
    include: userWithAvatarInclude,
  });

  return res.json({
    message: "User unrestricted and set to active",
    user: toPublicUser(user),
  });
});

function retiredEmail(userId: bigint) {
  return `deleted.${userId}.${Date.now().toString(36)}@users.invalid`.slice(0, 255);
}

/** Soft-delete. The signed-in super admin cannot remove their own account. */
dashboardUsersRouter.delete("/:id", async (req, res) => {
  const userId = parseUserId(String(req.params.id));
  if (!userId) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const actorId = req.auth!.userId;
  if (userId === actorId) {
    return res.status(400).json({
      code: "CANNOT_DELETE_SELF",
      message:
        "You cannot delete your own account. At least one super admin must remain.",
    });
  }

  const existing = await prisma.user.findFirst({
    where: { id: userId, deleted_at: null },
    include: { vendorProfile: { select: { slug: true } } },
  });
  if (!existing) {
    return res.status(404).json({ message: "User not found" });
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (existing.role === "super_admin") {
        const locked = await tx.$queryRaw<Array<{ id: bigint }>>`
          SELECT id FROM users
          WHERE role = 'super_admin' AND deleted_at IS NULL
          FOR UPDATE
        `;
        const others = locked.filter((row) => String(row.id) !== String(userId));
        if (others.length < 1) {
          throw new Error("LAST_SUPER_ADMIN");
        }
      }

      const now = new Date();
      await tx.user.update({
        where: { id: userId },
        data: {
          deleted_at: now,
          status: "inactive",
          email: retiredEmail(userId),
          username: null,
          phone: null,
        },
      });
      await tx.userSession.updateMany({
        where: { user_id: userId, is_revoked: false },
        data: { is_revoked: true, revoked_at: now },
      });
      await tx.vendor.updateMany({
        where: { user_id: userId, deleted_at: null },
        data: { deleted_at: now, status: "inactive" },
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "LAST_SUPER_ADMIN") {
      return res.status(400).json({
        code: "LAST_SUPER_ADMIN",
        message:
          "This is the last super admin. Deleting them would leave the shop with none.",
      });
    }
    throw err;
  }

  if (existing.vendorProfile?.slug) {
    revalidateFrontend(["stores", `store:${existing.vendorProfile.slug}`]);
  }

  return res.json({ message: "User deleted" });
});
