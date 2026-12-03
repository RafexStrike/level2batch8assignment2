import { Router } from "express";
import { createBooking, getUserBookings } from "../controllers/bookings.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

export const bookingsRouter = Router();

bookingsRouter.get("/", authenticate, getUserBookings);
bookingsRouter.post("/", authenticate, createBooking);