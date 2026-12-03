import { AppError } from "../errors/app-error.js";
import {
  createBooking as insertBooking,
  getUserBookings as selectUserBookings,
  type BookingRecord,
  type UserBookingRecord,
} from "../repositories/bookings.repository.js";

interface BookingInput {
  event_id: number;
  tickets_booked: number;
}

function parseBookingInput(body: unknown): BookingInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Request body must be an object", 400);
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set(["event_id", "tickets_booked"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new AppError("Request body contains unsupported fields", 400);
  }

  if (!Object.hasOwn(input, "event_id") || !Number.isSafeInteger(input.event_id) || (input.event_id as number) <= 0) {
    throw new AppError("event_id must be a positive integer", 400);
  }
  if (
    !Object.hasOwn(input, "tickets_booked") ||
    !Number.isSafeInteger(input.tickets_booked) ||
    (input.tickets_booked as number) <= 0 ||
    (input.tickets_booked as number) > 2_147_483_647
  ) {
    throw new AppError("tickets_booked must be a positive 32-bit integer", 400);
  }

  return {
    event_id: input.event_id as number,
    tickets_booked: input.tickets_booked as number,
  };
}

export async function createBooking(
  body: unknown,
  attendeeId: number | string,
): Promise<BookingRecord> {
  const input = parseBookingInput(body);
  const result = await insertBooking(input.event_id, attendeeId, input.tickets_booked);

  switch (result.status) {
    case "created":
      return result.booking;
    case "not_found":
      throw new AppError("Event not found", 404);
    case "organizer_booking":
      throw new AppError("Organizers cannot book their own events", 403);
    case "event_passed":
      throw new AppError("Event date has passed", 400);
    case "insufficient_seats":
      throw new AppError("Insufficient available seats", 400);
  }
}

export async function getUserBookings(attendeeId: number | string): Promise<UserBookingRecord[]> {
  return selectUserBookings(attendeeId);
}