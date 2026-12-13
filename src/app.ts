import express from "express";
import { AppError } from "./errors/app-error.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { bookingsRouter } from "./modules/booking/booking.routes.js";
import { eventsRouter } from "./modules/event/event.routes.js";

const app = express();

app.use(express.json());
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/bookings", bookingsRouter);
app.use("/api/v1/events", eventsRouter);
app.use((_request, _response, next) => {
  next(new AppError("Route not found", 404));
});
app.use(errorMiddleware);

export default app;