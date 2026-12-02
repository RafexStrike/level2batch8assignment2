import type { Server } from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./config/database.js";

export async function startServer(): Promise<Server> {
  try {
    await pool.query("SELECT 1");
  } catch {
    await pool.end();
    throw new Error("Unable to connect to the database; server was not started.");
  }

  console.log("Database connection established.");

  const server = app.listen(env.PORT);
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
  } catch {
    await pool.end();
    throw new Error("HTTP server failed to start; check the port configuration.");
  }

  console.log(`Server listening on port ${env.PORT}.`);
  return server;
}