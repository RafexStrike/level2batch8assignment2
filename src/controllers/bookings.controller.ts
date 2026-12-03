import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import { createBooking as createBookingService } from "../services/bookings.service.js";

export const createBooking: RequestHandler = async (request, response) => {
  if (!request.user) {
    throw new AppError("Authentication required", 401);
  }

  const booking = await createBookingService(request.body, request.user.id);
  response.status(201).json({
    success: true,
    message: "Tickets booked successfully",
    data: booking,
  });
};