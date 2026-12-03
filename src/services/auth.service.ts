import bcrypt from "bcrypt";
import { AppError } from "../errors/app-error.js";
import type { UserRole } from "../types/index.js";
import { createUser, type CreatedUser } from "../repositories/auth.repository.js";

interface SignupInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

function parseSignupInput(body: unknown): SignupInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Request body must be an object", 400);
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set(["name", "email", "password", "role"]);
  if (Object.keys(input).some((key) => !allowedFields.has(key))) {
    throw new AppError("Request body contains unsupported fields", 400);
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const role = input.role === undefined ? "attendee" : input.role;

  if (!name || !email || !password) {
    throw new AppError("Name, email, and password are required", 400);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError("Email must be valid", 400);
  }
  if (role !== "attendee" && role !== "organizer") {
    throw new AppError("Role must be attendee or organizer", 400);
  }

  return { name, email, password, role };
}

export async function registerUser(body: unknown): Promise<CreatedUser> {
  const input = parseSignupInput(body);
  const hashedPassword = await bcrypt.hash(input.password, 10);

  return createUser({ ...input, password: hashedPassword });
}