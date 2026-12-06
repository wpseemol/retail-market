import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { verifyAccessToken } from "../lib/token.js";
import { toPublicUser, userWithAvatarInclude } from "../lib/user.js";

export type AuthUser = ReturnType<typeof toPublicUser>;

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: bigint;
        role: UserRole;
        user: AuthUser;
        /** `user_sessions.id` from the access token, when present. */
        sessionId?: string;
      };
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const token = header.slice("Bearer ".length).trim();
    const payload = verifyAccessToken(token);
    const userId = BigInt(payload.sub);

    const [user, session] = await Promise.all([
      prisma.user.findFirst({
        where: { id: userId, deleted_at: null },
        include: userWithAvatarInclude,
      }),
      payload.sid
        ? prisma.userSession.findUnique({
            where: { id: payload.sid },
            select: { user_id: true, is_revoked: true },
          })
        : Promise.resolve(null),
    ]);

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    if (payload.sid && (!session || session.is_revoked || session.user_id !== user.id)) {
      return res.status(401).json({
        message: "Session revoked or expired — please log in again",
        code: "SESSION_REVOKED",
      });
    }

    if (user.status !== "active") {
      return res.status(403).json({ message: `Account is ${user.status}` });
    }

    req.auth = {
      userId: user.id,
      role: user.role,
      user: toPublicUser(user),
      sessionId: payload.sid,
    };

    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

/**
 * Guest-friendly routes: no `Authorization` header → continue as guest.
 * A header that is present but invalid still returns 401 so the client can refresh.
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.headers.authorization) return next();
  return requireAuth(req, res, next);
}

export function requireRoles(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ message: "Authentication required" });
    }

    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({ message: "Insufficient permissions" });
    }

    return next();
  };
}

export const STAFF_ROLES: UserRole[] = [
  "super_admin",
  "admin",
  "moderator",
  "vendor",
];
