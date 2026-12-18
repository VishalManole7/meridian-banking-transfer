import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../errors.js";

export interface AdminProfile {
  email: string;
  name: string;
  role: "ADMIN";
}

export interface CustomerSessionPayload {
  accountId: number;
  accountNumber: string;
  role: "CUSTOMER";
}

interface SignedPayload {
  role: "ADMIN" | "CUSTOMER";
  email?: string;
  accountId?: number;
  accountNumber?: string;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      auth?:
        | { role: "ADMIN"; admin: AdminProfile }
        | { role: "CUSTOMER"; customer: CustomerSessionPayload };
    }
  }
}

function getAdminCredentials(): { email: string; password: string } {
  return {
    email: process.env.ADMIN_EMAIL?.trim() || "admin@meridianbank.com",
    password: process.env.ADMIN_PASSWORD?.trim() || "Meridian@2026",
  };
}

function getTokenSecret(): string {
  return (
    process.env.ADMIN_TOKEN_SECRET?.trim() ||
    "meridian-dev-secret-change-in-prod"
  );
}

function signPayload(payload: SignedPayload): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = createHmac("sha256", getTokenSecret())
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sig}`;
}

export function verifyToken(token: string): SignedPayload {
  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new UnauthorizedError("Invalid or malformed session token");
  }
  const [payloadB64, providedSig] = parts;
  const expectedSig = createHmac("sha256", getTokenSecret())
    .update(payloadB64)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new UnauthorizedError("Invalid session signature");
  }

  let parsed: SignedPayload;
  try {
    parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as SignedPayload;
  } catch {
    throw new UnauthorizedError("Invalid session payload");
  }

  if (!parsed.exp || parsed.exp < Date.now()) {
    throw new UnauthorizedError("Session expired. Please sign in again");
  }

  return parsed;
}

export function authenticateAdmin(
  email: string,
  password: string
): { token: string; admin: AdminProfile & { title: string } } {
  const expected = getAdminCredentials();
  if (
    email.trim().toLowerCase() !== expected.email.toLowerCase() ||
    password !== expected.password
  ) {
    throw new UnauthorizedError("Invalid administrator email or password");
  }

  const token = signPayload({
    role: "ADMIN",
    email: expected.email,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  });

  return {
    token,
    admin: {
      email: expected.email,
      name: "Treasury Operations",
      role: "ADMIN",
      title: "Treasury Administrator",
    },
  };
}

export function issueCustomerToken(
  accountId: number,
  accountNumber: string
): string {
  return signPayload({
    role: "CUSTOMER",
    accountId,
    accountNumber,
    exp: Date.now() + 1000 * 60 * 60 * 24,
  });
}

function extractBearer(req: Request): string {
  const header = req.header("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) {
    throw new UnauthorizedError("Sign-in required to access this resource");
  }
  return header.slice("Bearer ".length).trim();
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  try {
    const token = extractBearer(req);
    const payload = verifyToken(token);
    if (payload.role === "ADMIN" && payload.email) {
      req.auth = {
        role: "ADMIN",
        admin: {
          email: payload.email,
          name: "Treasury Operations",
          role: "ADMIN",
        },
      };
      next();
      return;
    }
    if (
      payload.role === "CUSTOMER" &&
      typeof payload.accountId === "number" &&
      payload.accountNumber
    ) {
      req.auth = {
        role: "CUSTOMER",
        customer: {
          accountId: payload.accountId,
          accountNumber: payload.accountNumber,
          role: "CUSTOMER",
        },
      };
      next();
      return;
    }
    next(new UnauthorizedError("Invalid session claims"));
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, (err) => {
    if (err) {
      next(err);
      return;
    }
    if (req.auth?.role !== "ADMIN") {
      next(new ForbiddenError("Administrator privileges required"));
      return;
    }
    next();
  });
}
