import { pool } from "../../config/database.js";
import { serializeId } from "../../utils/ids.js";

export interface BookingRecord {
  id: number | string;
  event_id: number | string;
  attendee_id: number | string;
  tickets_booked: number;
  total_price: string;
  status: "confirmed";
  created_at: Date;
  updated_at: Date;
}

export interface CancelledBookingRecord {
  id: number | string;
  event_id: number | string;
  attendee_id: number | string;
  tickets_booked: number;
  total_price: string;
  status: "cancelled";
  created_at: Date;
  updated_at: Date;
}

export interface UserBookingRecord {
  id: number | string;
  event: {
    id: number | string;
    title: string;
    date: Date;
    location: string;
  };
  tickets_booked: number;
  total_price: string;
  status: "confirmed" | "cancelled";
  created_at: Date;
}

export type CreateBookingResult =
  | { status: "created"; booking: BookingRecord }
  | { status: "not_found" | "organizer_booking" | "event_passed" | "insufficient_seats" };

export type CancelBookingResult =
  | { status: "cancelled"; booking: CancelledBookingRecord }
  | { status: "booking_not_found" | "event_not_found" | "forbidden" | "already_cancelled" | "event_passed" };

function serializeBookingIds<T extends {
  id: number | string;
  event_id: number | string;
  attendee_id: number | string;
}>(booking: T): T {
  return {
    ...booking,
    id: serializeId(booking.id),
    event_id: serializeId(booking.event_id),
    attendee_id: serializeId(booking.attendee_id),
  };
}

export async function getUserBookings(attendeeId: number | string): Promise<UserBookingRecord[]> {
  const result = await pool.query<{
    id: number | string;
    event_id: number | string;
    event_title: string;
    event_date: Date;
    event_location: string;
    tickets_booked: number;
    total_price: string;
    status: "confirmed" | "cancelled";
    created_at: Date;
  }>(
    `SELECT b.id, e.id AS event_id, e.title AS event_title, e.date AS event_date,
            e.location AS event_location, b.tickets_booked, b.total_price,
            b.status, b.created_at
     FROM bookings AS b
     JOIN events AS e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [attendeeId],
  );

  return result.rows.map((booking) => ({
    id: serializeId(booking.id),
    event: {
      id: serializeId(booking.event_id),
      title: booking.event_title,
      date: booking.event_date,
      location: booking.event_location,
    },
    tickets_booked: booking.tickets_booked,
    total_price: booking.total_price,
    status: booking.status,
    created_at: booking.created_at,
  }));
}

export async function createBooking(
  eventId: number | string,
  attendeeId: number | string,
  ticketsBooked: number,
): Promise<CreateBookingResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const eventResult = await client.query<{
      organizer_id: number | string;
      available_seats: number;
      has_passed: boolean;
    }>(
      `SELECT organizer_id, available_seats, date <= clock_timestamp() AS has_passed
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId],
    );
    if (eventResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return { status: "not_found" };
    }

    const event = eventResult.rows[0]!;
    if (String(event.organizer_id) === String(attendeeId)) {
      await client.query("ROLLBACK");
      return { status: "organizer_booking" };
    }
    if (event.has_passed) {
      await client.query("ROLLBACK");
      return { status: "event_passed" };
    }
    if (event.available_seats < ticketsBooked) {
      await client.query("ROLLBACK");
      return { status: "insufficient_seats" };
    }

    await client.query(
      "UPDATE events SET available_seats = available_seats - $2 WHERE id = $1",
      [eventId, ticketsBooked],
    );
    const bookingResult = await client.query<BookingRecord>(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
        SELECT $1, $2, $3, price * $3::integer, 'confirmed'
       FROM events
       WHERE id = $1
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [eventId, attendeeId, ticketsBooked],
    );

    await client.query("COMMIT");
    return { status: "created", booking: serializeBookingIds(bookingResult.rows[0]!) };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function cancelBooking(
  bookingId: number | string,
  attendeeId: number | string,
): Promise<CancelBookingResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const initialBooking = await client.query<{ event_id: number | string }>(
      "SELECT event_id FROM bookings WHERE id = $1",
      [bookingId],
    );
    if (initialBooking.rows.length === 0) {
      await client.query("ROLLBACK");
      return { status: "booking_not_found" };
    }

    const eventId = initialBooking.rows[0]!.event_id;
    const eventResult = await client.query<{ has_passed: boolean }>(
      "SELECT date <= clock_timestamp() AS has_passed FROM events WHERE id = $1 FOR UPDATE",
      [eventId],
    );
    if (eventResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return { status: "event_not_found" };
    }

    const bookingResult = await client.query<CancelledBookingRecord>(
      `SELECT id, event_id, attendee_id, tickets_booked, total_price,
              status, created_at, updated_at
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId],
    );
    if (bookingResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return { status: "booking_not_found" };
    }

    const booking = bookingResult.rows[0]!;
    if (String(booking.event_id) !== String(eventId)) {
      await client.query("ROLLBACK");
      return { status: "event_not_found" };
    }
    if (String(booking.attendee_id) !== String(attendeeId)) {
      await client.query("ROLLBACK");
      return { status: "forbidden" };
    }
    if (booking.status === "cancelled") {
      await client.query("ROLLBACK");
      return { status: "already_cancelled" };
    }
    if (eventResult.rows[0]!.has_passed) {
      await client.query("ROLLBACK");
      return { status: "event_passed" };
    }

    const cancelledBooking = await client.query<CancelledBookingRecord>(
      `UPDATE bookings
       SET status = 'cancelled'
       WHERE id = $1
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [bookingId],
    );
    await client.query(
      "UPDATE events SET available_seats = available_seats + $2 WHERE id = $1",
      [eventId, booking.tickets_booked],
    );

    await client.query("COMMIT");
    return { status: "cancelled", booking: serializeBookingIds(cancelledBooking.rows[0]!) };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}