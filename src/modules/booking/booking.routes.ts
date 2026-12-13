import { Router } from "express";
import { cancelBooking, createBooking, getUserBookings } from "./booking.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";

export const bookingsRouter = Router();

bookingsRouter.get("/", authenticate, getUserBookings);
bookingsRouter.patch("/:id/cancel", authenticate, cancelBooking);
bookingsRouter.post("/", authenticate, createBooking);