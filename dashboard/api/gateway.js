import { isIP } from "node:net";

const API_ORIGIN = "https://api.niyenin.com";

function header(req, name) {
  const value = req.headers?.[name];
  return Array.isArray(value) ? value[0] : value || "";
}

function targetPath(req) {
  const queryPath = req.query?.path;
  if (Array.isArray(queryPath) && queryPath.length > 0) {
    return `/api/${queryPath.map((part) => String(part)).join("/")}`;
  }
  if (typeof queryPath === "string" && queryPath) {
    return `/api/${queryPath}`;
  }

  const forwarded = header(req, "x-forwarded-uri") || header(req, "x-invoke-path");
  if (forwarded.startsWith("/api/") || forwarded === "/api") {
    return forwarded.split("?")[0];
  }

  const raw = req.url || "/api";
  if (raw.startsWith("/api/") || raw === "/api") return raw.split("?")[0];
  return "/api";
}

/** Real staff IP for API rate limits; trusted only with the shared PROXY_IP_SECRET. */
function clientIpHeaders(req) {
  const secret = process.env.PROXY_IP_SECRET?.trim();
  if (!secret) return {};
  const parts = header(req, "x-forwarded-for")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const ip = (parts.at(-1) || header(req, "x-real-ip")).replace(/^\[|\]$/g, "");
  if (!ip || ip.length > 45 || isIP(ip) === 0) return {};
  return { "X-Client-Ip-Secret": secret, "X-Real-Client-Ip": ip };
}

function search(req) {
  const raw = req.url || "";
  const q = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  const params = new URLSearchParams(q);
  params.delete("path");
  const text = params.toString();
  return text ? `?${text}` : "";
}

function parsedBody(req) {
  if (req.body == null || req.body === "") return undefined;
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body);
  return Buffer.from(JSON.stringify(req.body));
}

function readBody(req) {
  if (typeof req[Symbol.asyncIterator] !== "function") {
    return Promise.resolve(parsedBody(req));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (chunks.length) {
        resolve(Buffer.concat(chunks));
        return;
      }
      resolve(parsedBody(req));
    });
    req.on("error", reject);
  });
}

function readCookie(req, name) {
  const raw = header(req, "cookie");
  if (!raw) return "";
  const prefix = `${name}=`;
  for (const part of raw.split(";")) {
    const item = part.trim();
    if (item.startsWith(prefix)) {
      try {
        return decodeURIComponent(item.slice(prefix.length));
      } catch {
        return item.slice(prefix.length);
      }
    }
  }
  return "";
}

/** Bearer value. Custom header and cookie survive when Authorization is removed. */
function staffBearer(req) {
  const custom = header(req, "x-staff-token").trim().replace(/^Bearer\s+/i, "");
  if (custom) return custom;
  const authorization = header(req, "authorization").trim().replace(/^Bearer\s+/i, "");
  if (authorization) return authorization;
  return readCookie(req, "rm_access").trim().replace(/^Bearer\s+/i, "");
}

function send(res, status, body, headers) {
  res.statusCode = status;
  for (const [name, value] of Object.entries(headers)) {
    if (value) res.setHeader(name, value);
  }
  res.end(body);
}

/**
 * Every dashboard /api call is rewritten here.
 * The public key and secret stay in Vercel env, not in the browser bundle.
 */
export default async function handler(req, res) {
  const publicKey = process.env.API_PUBLIC_KEY?.trim() ?? "";
  const secretKey = process.env.API_SECRET_KEY?.trim() ?? "";
  if (!publicKey || !secretKey) {
    send(res, 500, JSON.stringify({
      message: "Set API_PUBLIC_KEY and API_SECRET_KEY on the dashboard host.",
      code: "API_KEY_REQUIRED",
    }), { "Content-Type": "application/json" });
    return;
  }

  try {
    const targetBase = (process.env.API_PROXY_TARGET || API_ORIGIN).replace(/\/$/, "");
    const method = req.method || "GET";
    const path = targetPath(req);
    if (/(^|\/)\.{1,2}(\/|$)|\\/.test(path)) {
      send(res, 404, JSON.stringify({ message: "Not found" }), { "Content-Type": "application/json" });
      return;
    }
    const upstreamUrl = `${targetBase}${path}${search(req)}`;
    const body = method === "GET" || method === "HEAD" ? undefined : await readBody(req);
    const headers = {
      "X-Public-Key": publicKey,
      "X-Api-Secret": secretKey,
      Accept: header(req, "accept") || "application/json",
      ...clientIpHeaders(req),
    };
    const userAgent = header(req, "user-agent");
    if (userAgent) headers["User-Agent"] = userAgent.slice(0, 2000);
    const bearer = staffBearer(req);
    const contentType = header(req, "content-type");
    const csrf = header(req, "x-csrf-token");
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    if (contentType) headers["Content-Type"] = contentType;
    if (csrf) headers["X-CSRF-Token"] = csrf;
    const cookie = header(req, "cookie");
    if (cookie) headers.Cookie = cookie;

    const upstream = await fetch(upstreamUrl, { method, headers, body });
    const payload = Buffer.from(await upstream.arrayBuffer());
    const out = { "Cache-Control": "private, no-store" };
    const type = upstream.headers.get("content-type");
    if (type) out["Content-Type"] = type;
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) out["Content-Disposition"] = disposition;
    const total = upstream.headers.get("x-total-rows");
    if (total) out["X-Total-Rows"] = total;
    const setCookie = upstream.headers.getSetCookie?.() ?? [];
    if (setCookie.length) {
      res.setHeader("Set-Cookie", setCookie);
    } else {
      const single = upstream.headers.get("set-cookie");
      if (single) out["Set-Cookie"] = single;
    }
    send(res, upstream.status, payload, out);
  } catch (err) {
    console.error("[gateway] upstream failed", err);
    send(
      res,
      502,
      JSON.stringify({
        message: "The API host did not respond. Check API_PROXY_TARGET on Vercel.",
        code: "API_GATEWAY_UPSTREAM",
      }),
      { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
    );
  }
}
