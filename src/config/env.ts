import { config } from "dotenv";

config();

function requiredValue(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}.`);
  }
  return value;
}

function readPort(): number {
  const value = requiredValue("PORT");
  if (!/^\d+$/.test(value)) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  const port = Number(value);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }
  return port;
}

export const env = {
  DATABASE_URL: requiredValue("DATABASE_URL"),
  JWT_SECRET: requiredValue("JWT_SECRET"),
  JWT_EXPIRES_IN: requiredValue("JWT_EXPIRES_IN"),
  PORT: readPort(),
};