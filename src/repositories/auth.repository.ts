import { pool } from "../config/database.js";
import { AppError } from "../errors/app-error.js";
import type { UserRole } from "../types/index.js";

interface NewUser {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface CreatedUser {
  id: number | string;
  name: string;
  email: string;
  role: UserRole;
  created_at: Date;
  updated_at: Date;
}

export interface LoginUser {
  id: number | string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export async function findUserByEmail(email: string): Promise<LoginUser | undefined> {
  const result = await pool.query<LoginUser>(
    `SELECT id, name, email, password, role
     FROM users
     WHERE email = $1`,
    [email],
  );

  const user = result.rows[0];
  if (!user) {
    return undefined;
  }

  const numericId = Number(user.id);
  return {
    ...user,
    id: Number.isSafeInteger(numericId) ? numericId : user.id,
  };
}

export async function createUser(user: NewUser): Promise<CreatedUser> {
  try {
    const result = await pool.query<CreatedUser>(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at, updated_at`,
      [user.name, user.email, user.password, user.role],
    );

    const createdUser = result.rows[0]!;
    const numericId = Number(createdUser.id);
    return {
      ...createdUser,
      id: Number.isSafeInteger(numericId) ? numericId : createdUser.id,
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      throw new AppError("Email is already registered", 409);
    }
    throw error;
  }
}