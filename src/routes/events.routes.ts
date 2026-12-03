import { Router } from "express";
import { createEvent, deleteEvent, getEvent, listEvents, updateEvent } from "../controllers/events.controller.js";
import { authenticate, authorizeRoles } from "../middlewares/auth.middleware.js";

export const eventsRouter = Router();

eventsRouter.post("/", authenticate, authorizeRoles("organizer"), createEvent);
eventsRouter.get("/", listEvents);
eventsRouter.get("/:id", getEvent);
eventsRouter.patch("/:id", authenticate, authorizeRoles("organizer"), updateEvent);
eventsRouter.delete("/:id", authenticate, authorizeRoles("organizer"), deleteEvent);