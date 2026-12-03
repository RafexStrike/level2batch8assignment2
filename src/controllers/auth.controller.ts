import type { RequestHandler } from "express";
import { loginUser, registerUser } from "../services/auth.service.js";

export const signup: RequestHandler = async (request, response) => {
  const user = await registerUser(request.body);

  response.status(201).json({
    success: true,
    message: "User registered successfully",
    data: user,
  });
};

export const login: RequestHandler = async (request, response) => {
  const data = await loginUser(request.body);

  response.status(200).json({
    success: true,
    message: "Login successful",
    data,
  });
};