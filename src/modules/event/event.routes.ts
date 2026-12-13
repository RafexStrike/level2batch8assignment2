import { Router } from "express";
import { createEvent, deleteEvent, getEvent, listEvents, updateEvent } from "./event.controller.js";
import { authenticate, authorizeRoles } from "../../middleware/auth.middleware.js";

export const eventsRouter = Router();

eventsRouter.post("/", authenticate, authorizeRoles("organizer"), createEvent);
eventsRouter.get("/", listEvents);
eventsRouter.get("/:id", getEvent);
eventsRouter.patch("/:id", authenticate, updateEvent);
eventsRouter.delete("/:id", authenticate, deleteEvent);