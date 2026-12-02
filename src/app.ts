import express from "express";
import { AppError } from "./errors/app-error.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";

const app = express();

app.use(express.json());
app.use((_request, _response, next) => {
  next(new AppError("Route not found", 404));
});
app.use(errorMiddleware);

export default app;