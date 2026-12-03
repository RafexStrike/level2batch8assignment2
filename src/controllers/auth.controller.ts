import type { RequestHandler } from "express";
import { registerUser } from "../services/auth.service.js";

export const signup: RequestHandler = async (request, response) => {
  const user = await registerUser(request.body);

  response.status(201).json({
    success: true,
    message: "User registered successfully",
    data: user,
  });
};