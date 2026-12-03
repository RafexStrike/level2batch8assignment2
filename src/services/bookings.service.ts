import { AppError } from "../errors/app-error.js";
import {
  cancelBooking as cancelBookingTransaction,
  createBooking as insertBooking,
  getUserBookings as selectUserBookings,
  type BookingRecord,
  type CancelledBookingRecord,
  type UserBookingRecord,
} from "../repositories/bookings.repository.js";

interface BookingInput {
  event_id: number | string;
  tickets_booked: number;
}

const MAX_POSTGRES_BIGINT = "9223372036854775807";

function parseBookingInput(body: unknown): BookingInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("Request body must be an object", 400);
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set(["event_id", "tickets_booked"]);
  if (Object.keys(input).some((field) => !allowedFields.has(field))) {
    throw new AppError("Request body contains unsupported fields", 400);
  }

  const eventId = input.event_id;
  const validNumericId = typeof eventId === "number" && Number.isSafeInteger(eventId) && eventId > 0;
  const validStringId =
    typeof eventId === "string" &&
    /^[1-9]\d*$/.test(eventId) &&
    (eventId.length < MAX_POSTGRES_BIGINT.length ||
      (eventId.length === MAX_POSTGRES_BIGINT.length && eventId <= MAX_POSTGRES_BIGINT));
  if (!Object.hasOwn(input, "event_id") || (!validNumericId && !validStringId)) {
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
    event_id: eventId as number | string,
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

function parseBookingId(idValue: unknown): number {
  if (typeof idValue !== "string" || !/^\d+$/.test(idValue)) {
    throw new AppError("Booking ID must be a positive integer", 400);
  }

  const id = Number(idValue);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError("Booking ID must be a positive integer", 400);
  }

  return id;
}

export async function cancelBooking(
  idValue: unknown,
  attendeeId: number | string,
): Promise<CancelledBookingRecord> {
  const bookingId = parseBookingId(idValue);
  const result = await cancelBookingTransaction(bookingId, attendeeId);

  switch (result.status) {
    case "cancelled":
      return result.booking;
    case "booking_not_found":
      throw new AppError("Booking not found", 404);
    case "event_not_found":
      throw new AppError("Associated event not found", 404);
    case "forbidden":
      throw new AppError("You can only cancel your own bookings", 403);
    case "already_cancelled":
      throw new AppError("Booking is already cancelled", 409);
    case "event_passed":
      throw new AppError("Event date has already passed", 400);
  }
}