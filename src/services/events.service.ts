import { AppError } from "../errors/app-error.js";
import {
  createEvent as insertEvent,
  getEventById as fetchEventById,
  listEvents as fetchEvents,
  type EventRecord,
  type EventWithOrganizer,
} from "../repositories/events.repository.js";

interface NewEventInput {
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  price: number;
}

function parseNewEvent(body: unknown): NewEventInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Request body must be an object", 400);
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set([
    "title",
    "description",
    "category",
    "date",
    "location",
    "total_seats",
    "price",
  ]);
  if (Object.keys(input).some((key) => !allowedFields.has(key))) {
    throw new AppError("Request body contains unsupported fields", 400);
  }

  const textFields = ["title", "description", "category", "location"] as const;
  for (const field of textFields) {
    if (typeof input[field] !== "string" || input[field].trim() === "") {
      throw new AppError(`${field} must be a non-empty string`, 400);
    }
  }

  if (typeof input.date !== "string" || input.date.trim() === "") {
    throw new AppError("date must be a valid date", 400);
  }
  const date = new Date(input.date);
  if (Number.isNaN(date.getTime())) {
    throw new AppError("date must be a valid date", 400);
  }

  if (!Number.isInteger(input.total_seats) || (input.total_seats as number) <= 0) {
    throw new AppError("total_seats must be a positive integer", 400);
  }
  if (typeof input.price !== "number" || !Number.isFinite(input.price) || input.price < 0) {
    throw new AppError("price must be a non-negative number", 400);
  }

  return {
    title: (input.title as string).trim(),
    description: (input.description as string).trim(),
    category: (input.category as string).trim(),
    date,
    location: (input.location as string).trim(),
    total_seats: input.total_seats as number,
    price: input.price,
  };
}

export async function createEvent(body: unknown, organizerId: number | string): Promise<EventRecord> {
  const input = parseNewEvent(body);
  return insertEvent({ ...input, organizer_id: organizerId });
}

export async function listEvents(searchValue: unknown): Promise<EventRecord[]> {
  if (searchValue === undefined) {
    return fetchEvents();
  }
  if (typeof searchValue !== "string") {
    throw new AppError("search must be a string", 400);
  }

  return fetchEvents(searchValue);
}

export async function getEvent(idValue: unknown): Promise<EventWithOrganizer> {
  if (typeof idValue !== "string" || !/^\d+$/.test(idValue)) {
    throw new AppError("Event ID must be a positive integer", 400);
  }

  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError("Event ID must be a positive integer", 400);
  }

  const event = await fetchEventById(id);
  if (!event) {
    throw new AppError("Event not found", 404);
  }

  return event;
}