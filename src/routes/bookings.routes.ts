import { Router } from "express";
import { cancelBooking, createBooking, getUserBookings } from "../controllers/bookings.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

export const bookingsRouter = Router();

bookingsRouter.get("/", authenticate, getUserBookings);
bookingsRouter.patch("/:id/cancel", authenticate, cancelBooking);
bookingsRouter.post("/", authenticate, createBooking);