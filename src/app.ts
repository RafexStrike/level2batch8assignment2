import express from "express";
import { AppError } from "./errors/app-error.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import { authRouter } from "./routes/auth.routes.js";
import { bookingsRouter } from "./routes/bookings.routes.js";
import { eventsRouter } from "./routes/events.routes.js";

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