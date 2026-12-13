import type { ErrorRequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import type { ErrorResponse } from "../types/index.js";

export const errorMiddleware: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof AppError) {
    const body: ErrorResponse = {
      success: false,
      message: error.message,
      ...(error.errors ? { errors: error.errors } : {}),
    };
    response.status(error.statusCode).json(body);
    return;
  }

  if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed") {
    const body: ErrorResponse = {
      success: false,
      message: "Validation Error",
      errors: [{ field: "body", message: "Must be valid JSON" }],
    };
    response.status(400).json(body);
    return;
  }

  const body: ErrorResponse = { success: false, message: "Internal server error" };
  response.status(500).json(body);
};