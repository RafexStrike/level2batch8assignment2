import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import {
  cancelBooking as cancelBookingService,
  createBooking as createBookingService,
  getUserBookings as getUserBookingsService,
} from "../services/bookings.service.js";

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

export const getUserBookings: RequestHandler = async (request, response) => {
  if (!request.user) {
    throw new AppError("Authentication required", 401);
  }

  const bookings = await getUserBookingsService(request.user.id);
  response.status(200).json({
    success: true,
    message: "Bookings retrieved successfully",
    data: bookings,
  });
};

export const cancelBooking: RequestHandler = async (request, response) => {
  if (!request.user) {
    throw new AppError("Authentication required", 401);
  }

  const booking = await cancelBookingService(request.params.id, request.user.id);
  response.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    data: booking,
  });
};