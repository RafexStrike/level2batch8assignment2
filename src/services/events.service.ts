import { AppError } from "../errors/app-error.js";
import {
  createEvent as insertEvent,
  deleteEvent as removeEvent,
  getEventById as fetchEventById,
  listEvents as fetchEvents,
  updateEvent as persistEventUpdate,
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

type EventUpdateInput = Partial<Pick<NewEventInput, "title" | "description" | "category" | "date" | "location" | "total_seats" | "price">>;

const MAX_EVENT_SEATS = 2_147_483_647;
const MAX_EVENT_PRICE = 99_999_999.99;

function isValidPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_EVENT_PRICE;
}

function parseEventId(idValue: unknown): number {
  if (typeof idValue !== "string" || !/^\d+$/.test(idValue)) {
    throw new AppError("Event ID must be a positive integer", 400);
  }

  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError("Event ID must be a positive integer", 400);
  }

  return id;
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

  if (!Number.isSafeInteger(input.total_seats) || (input.total_seats as number) <= 0 || (input.total_seats as number) > MAX_EVENT_SEATS) {
    throw new AppError("total_seats must be a positive integer", 400);
  }
  if (!isValidPrice(input.price)) {
    throw new AppError("price must be a non-negative number no greater than 99999999.99", 400);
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

function parseEventUpdate(body: unknown): EventUpdateInput {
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
  const fields = Object.keys(input);
  if (fields.some((field) => !allowedFields.has(field))) {
    throw new AppError("Request body contains unsupported fields", 400);
  }
  if (fields.length === 0) {
    throw new AppError("Request body must contain at least one update field", 400);
  }

  const update: EventUpdateInput = {};
  const textFields = ["title", "description", "category", "location"] as const;
  for (const field of textFields) {
    if (Object.hasOwn(input, field)) {
      const value = input[field];
      if (typeof value !== "string" || value.trim() === "") {
        throw new AppError(`${field} must be a non-empty string`, 400);
      }
      update[field] = value.trim();
    }
  }

  if (Object.hasOwn(input, "date")) {
    const value = input.date;
    if (typeof value !== "string" || value.trim() === "") {
      throw new AppError("date must be a valid date", 400);
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      throw new AppError("date must be a valid date", 400);
    }
    update.date = date;
  }

  if (Object.hasOwn(input, "total_seats")) {
    const value = input.total_seats;
    if (!Number.isSafeInteger(value) || (value as number) <= 0 || (value as number) > MAX_EVENT_SEATS) {
      throw new AppError("total_seats must be a positive integer", 400);
    }
    update.total_seats = value as number;
  }

  if (Object.hasOwn(input, "price")) {
    const value = input.price;
    if (!isValidPrice(value)) {
      throw new AppError("price must be a non-negative number no greater than 99999999.99", 400);
    }
    update.price = value;
  }

  return update;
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
  const id = parseEventId(idValue);
  const event = await fetchEventById(id);
  if (!event) {
    throw new AppError("Event not found", 404);
  }

  return event;
}

export async function updateEvent(
  idValue: unknown,
  body: unknown,
  organizerId: number | string,
): Promise<EventRecord> {
  const id = parseEventId(idValue);
  const updates = parseEventUpdate(body);
  const result = await persistEventUpdate(id, organizerId, updates);

  if (result.status === "not_found") {
    throw new AppError("Event not found", 404);
  }
  if (result.status === "forbidden") {
    throw new AppError("You do not own this event", 403);
  }
  if (result.status === "insufficient_seats") {
    throw new AppError("total_seats cannot be less than confirmed tickets sold", 400);
  }

  if (result.status === "updated") {
    return result.event;
  }

  throw new Error("Unexpected event update result");
}

export async function deleteEvent(
  idValue: unknown,
  organizerId: number | string,
): Promise<void> {
  const id = parseEventId(idValue);
  const result = await removeEvent(id, organizerId);

  if (result.status === "not_found") {
    throw new AppError("Event not found", 404);
  }
  if (result.status === "forbidden") {
    throw new AppError("You do not own this event", 403);
  }
  if (result.status === "has_confirmed_bookings") {
    throw new AppError("Event has confirmed bookings", 400);
  }
}