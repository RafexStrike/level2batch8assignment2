import { pool } from "../config/database.js";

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

export type CreateBookingResult =
  | { status: "created"; booking: BookingRecord }
  | { status: "not_found" | "organizer_booking" | "event_passed" | "insufficient_seats" };

export async function createBooking(
  eventId: number,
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
    return { status: "created", booking: bookingResult.rows[0]! };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}