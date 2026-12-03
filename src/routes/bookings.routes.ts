import { Router } from "express";
import { createBooking } from "../controllers/bookings.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

export const bookingsRouter = Router();

bookingsRouter.post("/", authenticate, createBooking);