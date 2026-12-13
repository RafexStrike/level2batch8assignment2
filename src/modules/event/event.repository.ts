import { pool } from "../../config/database.js";
import { serializeId } from "../../utils/ids.js";

export interface EventRecord {
  id: number | string;
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  available_seats: number;
  price: string | number;
  organizer_id: number | string;
  created_at: Date;
  updated_at: Date;
}

export interface EventWithOrganizer extends EventRecord {
  organizer: {
    id: number | string;
    name: string;
    email: string;
  };
}

export interface NewEvent {
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  price: number;
  organizer_id: number | string;
}

type EventUpdate = Partial<Pick<NewEvent, "title" | "description" | "category" | "date" | "location" | "total_seats" | "price">>;

function serializeEvent(event: EventRecord): EventRecord {
  return {
    ...event,
    id: serializeId(event.id),
    organizer_id: serializeId(event.organizer_id),
  };
}

export type UpdateEventResult =
  | { status: "updated"; event: EventRecord }
  | { status: "not_found" | "forbidden" | "insufficient_seats" };

export type DeleteEventResult =
  | { status: "deleted" }
  | { status: "not_found" | "forbidden" | "has_confirmed_bookings" };

export async function createEvent(event: NewEvent): Promise<EventRecord> {
  const result = await pool.query<EventRecord>(
    `INSERT INTO events (
       title, description, category, date, location,
       total_seats, available_seats, price, organizer_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
     RETURNING id, title, description, category, date, location,
               total_seats, available_seats, price, organizer_id,
               created_at, updated_at`,
    [
      event.title,
      event.description,
      event.category,
      event.date,
      event.location,
      event.total_seats,
      event.price,
      event.organizer_id,
    ],
  );

  return serializeEvent(result.rows[0]!);
}

export async function listEvents(search?: string): Promise<EventRecord[]> {
  if (search === undefined) {
    const result = await pool.query<EventRecord>(
      `SELECT id, title, description, category, date, location,
              total_seats, available_seats, price, organizer_id,
              created_at, updated_at
       FROM events
       ORDER BY created_at DESC`,
    );
    return result.rows.map(serializeEvent);
  }

  const result = await pool.query<EventRecord>(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     WHERE title ILIKE $1 OR description ILIKE $1
     ORDER BY created_at DESC`,
    [`%${search}%`],
  );
  return result.rows.map(serializeEvent);
}

export async function getEventById(id: number | string): Promise<EventWithOrganizer | undefined> {
  const result = await pool.query<EventRecord & {
    organizer_details_id: number | string;
    organizer_name: string;
    organizer_email: string;
  }>(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.id AS organizer_details_id, u.name AS organizer_name,
            u.email AS organizer_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id],
  );

  const event = result.rows[0];
  if (!event) {
    return undefined;
  }

  const { organizer_details_id, organizer_name, organizer_email, ...record } = event;
  return {
    ...serializeEvent(record),
    organizer: {
      id: serializeId(organizer_details_id),
      name: organizer_name,
      email: organizer_email,
    },
  };
}

export async function updateEvent(
  id: number | string,
  organizerId: number | string,
  updates: EventUpdate,
): Promise<UpdateEventResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query<{ organizer_id: number | string }>(
      "SELECT organizer_id FROM events WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return { status: "not_found" };
    }
    if (String(existing.rows[0]!.organizer_id) !== String(organizerId)) {
      await client.query("ROLLBACK");
      return { status: "forbidden" };
    }

    const assignments: string[] = [];
    const values: unknown[] = [];
    const columns: Record<keyof EventUpdate, string> = {
      title: "title",
      description: "description",
      category: "category",
      date: "date",
      location: "location",
      total_seats: "total_seats",
      price: "price",
    };

    for (const [field, value] of Object.entries(updates) as [keyof EventUpdate, EventUpdate[keyof EventUpdate]][]) {
      values.push(value);
      assignments.push(`${columns[field]} = $${values.length}`);
    }

    if (updates.total_seats !== undefined) {
      const soldResult = await client.query<{ confirmed_tickets_sold: string }>(
        `SELECT COALESCE(SUM(tickets_booked), 0)::text AS confirmed_tickets_sold
         FROM bookings
         WHERE event_id = $1 AND status = 'confirmed'`,
        [id],
      );
      const confirmedTicketsSold = BigInt(soldResult.rows[0]!.confirmed_tickets_sold);
      const availableSeats = BigInt(updates.total_seats) - confirmedTicketsSold;
      if (availableSeats < 0n) {
        await client.query("ROLLBACK");
        return { status: "insufficient_seats" };
      }

      values.push(Number(availableSeats));
      assignments.push(`available_seats = $${values.length}`);
    }

    values.push(id);
    const result = await client.query<EventRecord>(
      `UPDATE events
       SET ${assignments.join(", ")}
       WHERE id = $${values.length}
       RETURNING id, title, description, category, date, location,
                 total_seats, available_seats, price, organizer_id,
                 created_at, updated_at`,
      values,
    );
    await client.query("COMMIT");
    return { status: "updated", event: serializeEvent(result.rows[0]!) };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteEvent(
  id: number | string,
  organizerId: number | string,
): Promise<DeleteEventResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const existing = await client.query<{ organizer_id: number | string }>(
      "SELECT organizer_id FROM events WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (existing.rows.length === 0) {
      await client.query("ROLLBACK");
      return { status: "not_found" };
    }
    if (String(existing.rows[0]!.organizer_id) !== String(organizerId)) {
      await client.query("ROLLBACK");
      return { status: "forbidden" };
    }

    const confirmedBookings = await client.query(
      "SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1",
      [id],
    );
    if (confirmedBookings.rows.length > 0) {
      await client.query("ROLLBACK");
      return { status: "has_confirmed_bookings" };
    }

    await client.query("DELETE FROM events WHERE id = $1", [id]);
    await client.query("COMMIT");
    return { status: "deleted" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}