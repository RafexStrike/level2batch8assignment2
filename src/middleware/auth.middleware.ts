import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../errors/app-error.js";
import type { AuthenticatedUser, UserRole } from "../types/index.js";

const allowedRoles: readonly UserRole[] = ["attendee", "organizer"];

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  if (typeof value !== "object" || value === null || !("id" in value) || !("role" in value)) {
    return false;
  }

  const { id, role } = value;
  const validId =
    (typeof id === "string" && /^[1-9]\d*$/.test(id)) ||
    (typeof id === "number" && Number.isSafeInteger(id) && id > 0);

  return validId && typeof role === "string" && allowedRoles.includes(role as UserRole);
}

function readToken(authorization: string | undefined): string | undefined {
  if (!authorization) {
    return undefined;
  }

  const value = authorization.trim();
  const bearerMatch = /^Bearer\s+(\S+)$/i.exec(value);
  const token = bearerMatch?.[1] ?? value;
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
    ? token
    : undefined;
}

export const authenticate: RequestHandler = (request, _response, next) => {
  const token = readToken(request.get("authorization"));
  if (!token) {
    next(new AppError("Authentication required", 401));
    return;
  }

  try {
    const payload: unknown = jwt.verify(token, env.JWT_SECRET);
    if (!isAuthenticatedUser(payload)) {
      next(new AppError("Invalid token", 401));
      return;
    }

    request.user = { id: payload.id, role: payload.role };
    next();
  } catch {
    next(new AppError("Invalid token", 401));
  }
};

export function authorizeRoles(role: UserRole, ...additionalRoles: UserRole[]): RequestHandler {
  const roles = [role, ...additionalRoles];
  return (request, _response, next) => {
    if (!request.user) {
      next(new AppError("Authentication required", 401));
      return;
    }

    if (!roles.includes(request.user.role)) {
      next(new AppError("Insufficient permissions", 403));
      return;
    }

    next();
  };
}