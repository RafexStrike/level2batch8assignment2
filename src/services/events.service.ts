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
    throw new AppError("Validation Error", 400, [{ field: "id", message: "Must be a positive integer" }]);
  }

  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError("Validation Error", 400, [{ field: "id", message: "Must be a positive integer" }]);
  }

  return id;
}

function parseNewEvent(body: unknown): NewEventInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Must be an object" }]);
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
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Contains unsupported fields" }]);
  }

  const errors: Array<{ field: string; message: string }> = [];
  const textFields = ["title", "description", "category", "location"] as const;
  const textValues: Record<(typeof textFields)[number], string> = {
    title: "",
    description: "",
    category: "",
    location: "",
  };

  for (const field of textFields) {
    const value = input[field];
    if (typeof value !== "string" || value.trim() === "") {
      errors.push({ field, message: "Must be a non-empty string" });
    } else {
      textValues[field] = value.trim();
    }
  }

  let date: Date | undefined;
  if (typeof input.date !== "string" || input.date.trim() === "") {
    errors.push({ field: "date", message: "Must be a valid date" });
  } else {
    const parsedDate = new Date(input.date);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.push({ field: "date", message: "Must be a valid date" });
    } else {
      date = parsedDate;
    }
  }

  if (!Number.isSafeInteger(input.total_seats) || (input.total_seats as number) <= 0 || (input.total_seats as number) > MAX_EVENT_SEATS) {
    errors.push({ field: "total_seats", message: "Must be a positive integer" });
  }
  if (!isValidPrice(input.price)) {
    errors.push({ field: "price", message: "Must be a non-negative number no greater than 99999999.99" });
  }
  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
  }

  return {
    title: textValues.title,
    description: textValues.description,
    category: textValues.category,
    date: date!,
    location: textValues.location,
    total_seats: input.total_seats as number,
    price: input.price as number,
  };
}

function parseEventUpdate(body: unknown): EventUpdateInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Must be an object" }]);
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
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Contains unsupported fields" }]);
  }
  if (fields.length === 0) {
    throw new AppError("Validation Error", 400, [{ field: "body", message: "Must contain at least one update field" }]);
  }

  const errors: Array<{ field: string; message: string }> = [];
  const update: EventUpdateInput = {};
  const textFields = ["title", "description", "category", "location"] as const;
  for (const field of textFields) {
    if (Object.hasOwn(input, field)) {
      const value = input[field];
      if (typeof value !== "string" || value.trim() === "") {
        errors.push({ field, message: "Must be a non-empty string" });
      } else {
        update[field] = value.trim();
      }
    }
  }

  if (Object.hasOwn(input, "date")) {
    const value = input.date;
    if (typeof value !== "string" || value.trim() === "") {
      errors.push({ field: "date", message: "Must be a valid date" });
    } else {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        errors.push({ field: "date", message: "Must be a valid date" });
      } else {
        update.date = date;
      }
    }
  }

  if (Object.hasOwn(input, "total_seats")) {
    const value = input.total_seats;
    if (!Number.isSafeInteger(value) || (value as number) <= 0 || (value as number) > MAX_EVENT_SEATS) {
      errors.push({ field: "total_seats", message: "Must be a positive integer" });
    } else {
      update.total_seats = value as number;
    }
  }

  if (Object.hasOwn(input, "price")) {
    const value = input.price;
    if (!isValidPrice(value)) {
      errors.push({ field: "price", message: "Must be a non-negative number no greater than 99999999.99" });
    } else {
      update.price = value;
    }
  }

  if (errors.length > 0) {
    throw new AppError("Validation Error", 400, errors);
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
    throw new AppError("Validation Error", 400, [{ field: "search", message: "Must be a string" }]);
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
  role: "attendee" | "organizer",
): Promise<EventRecord> {
  const id = parseEventId(idValue);
  const event = await fetchEventById(id);
  if (!event) {
    throw new AppError("Event not found", 404);
  }
  if (role !== "organizer" || String(event.organizer_id) !== String(organizerId)) {
    throw new AppError("You do not own this event", 403);
  }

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
  role: "attendee" | "organizer",
): Promise<void> {
  const id = parseEventId(idValue);
  const event = await fetchEventById(id);
  if (!event) {
    throw new AppError("Event not found", 404);
  }
  if (role !== "organizer" || String(event.organizer_id) !== String(organizerId)) {
    throw new AppError("You do not own this event", 403);
  }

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