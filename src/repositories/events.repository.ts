import { pool } from "../config/database.js";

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

  return result.rows[0]!;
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
    return result.rows;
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
  return result.rows;
}

export async function getEventById(id: number): Promise<EventWithOrganizer | undefined> {
  const result = await pool.query<EventWithOrganizer>(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            json_build_object('id', u.id, 'name', u.name, 'email', u.email) AS organizer
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id],
  );

  return result.rows[0];
}