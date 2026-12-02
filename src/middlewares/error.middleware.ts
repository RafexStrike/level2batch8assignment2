import type { ErrorRequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import type { ErrorResponse } from "../types/index.js";

export const errorMiddleware: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof AppError) {
    const body: ErrorResponse = { success: false, message: error.message };
    response.status(error.statusCode).json(body);
    return;
  }

  const body: ErrorResponse = { success: false, message: "Internal server error" };
  response.status(500).json(body);
};