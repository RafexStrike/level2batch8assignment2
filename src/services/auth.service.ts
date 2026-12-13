import bcrypt from "bcrypt";
import { AppError } from "../errors/app-error.js";
import { signAuthToken } from "../utils/jwt.js";
import type { AuthenticatedUser, UserRole } from "../types/index.js";
import {
  createUser,
  findUserByEmail,
  type CreatedUser,
} from "../repositories/auth.repository.js";

interface SignupInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

interface LoginInput {
  email: string;
  password: string;
}

interface LoginResult {
  token: string;
  user: {
    id: number | string;
    name: string;
    email: string;
    role: UserRole;
  };
}

function parseSignupInput(body: unknown): SignupInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Must be an object" }]);
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set(["name", "email", "password", "role"]);
  if (Object.keys(input).some((key) => !allowedFields.has(key))) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Contains unsupported fields" }]);
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const role = input.role === undefined ? "attendee" : input.role;
  const errors: Array<{ field: string; message: string }> = [];

  if (!name) errors.push({ field: "name", message: "Must be a non-empty string" });
  if (!email) errors.push({ field: "email", message: "Must be a non-empty string" });
  if (!password) errors.push({ field: "password", message: "Must be a non-empty string" });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push({ field: "email", message: "Must be a valid email address" });
  }
  if (role !== "attendee" && role !== "organizer") {
    errors.push({ field: "role", message: "Must be attendee or organizer" });
  }
  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
  }

  return { name, email, password, role: role as UserRole };
}

function parseLoginInput(body: unknown): LoginInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Must be an object" }]);
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set(["email", "password"]);
  if (Object.keys(input).some((key) => !allowedFields.has(key))) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Contains unsupported fields" }]);
  }

  const email = typeof input.email === "string" ? input.email.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const errors: Array<{ field: string; message: string }> = [];

  if (!email) errors.push({ field: "email", message: "Must be a non-empty string" });
  if (!password) errors.push({ field: "password", message: "Must be a non-empty string" });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push({ field: "email", message: "Must be a valid email address" });
  }
  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
  }

  return { email, password };
}

export async function registerUser(body: unknown): Promise<CreatedUser> {
  const input = parseSignupInput(body);
  const hashedPassword = await bcrypt.hash(input.password, 10);

  return createUser({ ...input, password: hashedPassword });
}

export async function loginUser(body: unknown): Promise<LoginResult> {
  const input = parseLoginInput(body);
  const user = await findUserByEmail(input.email);

  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw new AppError("Invalid email or password", 401);
  }

  const authenticatedUser: AuthenticatedUser = { id: user.id, role: user.role };
  return {
    token: signAuthToken(authenticatedUser),
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
}