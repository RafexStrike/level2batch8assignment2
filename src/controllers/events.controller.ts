import type { RequestHandler } from "express";
import { AppError } from "../errors/app-error.js";
import {
  createEvent as createEventService,
  deleteEvent as deleteEventService,
  getEvent as getEventService,
  listEvents as listEventsService,
  updateEvent as updateEventService,
} from "../services/events.service.js";

export const createEvent: RequestHandler = async (request, response) => {
  if (!request.user) {
    throw new AppError("Authentication required", 401);
  }

  const event = await createEventService(request.body, request.user.id);
  response.status(201).json({
    success: true,
    message: "Event created successfully",
    data: event,
  });
};

export const listEvents: RequestHandler = async (request, response) => {
  const events = await listEventsService(request.query.search);
  response.status(200).json({
    success: true,
    message: "Events retrieved successfully",
    data: events,
  });
};

export const getEvent: RequestHandler = async (request, response) => {
  const event = await getEventService(request.params.id);
  response.status(200).json({
    success: true,
    message: "Event retrieved successfully",
    data: event,
  });
};

export const updateEvent: RequestHandler = async (request, response) => {
  if (!request.user) {
    throw new AppError("Authentication required", 401);
  }

  const event = await updateEventService(request.params.id, request.body, request.user.id, request.user.role);
  response.status(200).json({
    success: true,
    message: "Event updated successfully",
    data: event,
  });
};

export const deleteEvent: RequestHandler = async (request, response) => {
  if (!request.user) {
    throw new AppError("Authentication required", 401);
  }

  await deleteEventService(request.params.id, request.user.id, request.user.role);
  response.status(200).json({
    success: true,
    message: "Event deleted successfully",
    data: null,
  });
};