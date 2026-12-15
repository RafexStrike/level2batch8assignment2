# EventHive Backend

## Project Overview

EventHive is a backend API for creating events and booking tickets. Organizers can manage events. Attendees can browse events and manage their bookings.

Main features:

- User registration and login
- Attendee and organizer roles
- Event creation, browsing, searching, updating, and deletion
- Ticket booking and cancellation
- Available-seat tracking and total-price calculation

This project uses TypeScript, Node.js, Express.js, PostgreSQL, JSON Web Tokens, and bcrypt.

## Live Deployment

**Live backend URL:** [https://level2batch8assignment2.onrender.com/](https://level2batch8assignment2.onrender.com/)

The backend API is deployed on **Render**. The PostgreSQL database is hosted on **NeonDB**.

This live URL is the base URL for the backend API. A frontend deployment is not listed here.

## Features

- Register a user and log in.
- Choose the `attendee` or `organizer` role when registering.
- Let organizers create, update, and delete their own events.
- Let public users browse all events or search by title or description.
- Let authenticated users view event details and their own bookings.
- Let users book tickets and cancel their own bookings.
- Reduce `available_seats` when tickets are booked.
- Restore `available_seats` when a booking is cancelled.
- Calculate `total_price` from the event price and ticket count.

## Technology Stack

- Node.js 24
- TypeScript
- Express.js 5
- PostgreSQL
- `pg` for PostgreSQL connections
- JSON Web Tokens with `jsonwebtoken`
- `bcrypt` for password hashing
- `dotenv` for environment variables
- `tsx` for TypeScript development and tests

## Project Structure

```text
assignment2/
├── database/
│   └── schema.sql
├── scripts/
│   └── api-smoke-test.sh
├── src/
│   ├── config/
│   ├── errors/
│   ├── middleware/
│   ├── modules/
│   │   ├── auth/
│   │   ├── booking/
│   │   └── event/
│   ├── types/
│   ├── utils/
│   ├── app.ts
│   ├── index.ts
│   └── server.ts
├── tests/
│   └── ids.test.ts
├── .env.example
├── package.json
└── tsconfig.json
```

- `database/` contains the PostgreSQL table and trigger setup.
- `scripts/` contains the API smoke-test script.
- `src/config/` loads environment variables and creates the database pool.
- `src/middleware/` checks authentication and handles errors.
- `src/modules/auth/` contains signup and login files.
- `src/modules/event/` contains event routes, services, controllers, and database queries.
- `src/modules/booking/` contains booking and cancellation files.
- `src/types/` contains shared TypeScript types.
- `src/utils/` contains ID and JWT helpers.
- `tests/` contains the project tests.

## Installation and Setup

### 1. Clone the project

```bash
git clone https://github.com/RafexStrike/level2batch8assignment2.git
cd level2batch8assignment2
```

### 2. Install dependencies

```bash
npm install
```

The project requires Node.js 24. The `.nvmrc` file contains `24`.

### 3. Create the environment file

```bash
cp .env.example .env
```

Set the values in `.env`. Never commit real secrets or database credentials.

### 4. Set up PostgreSQL

Create a PostgreSQL database, then add its connection string to `DATABASE_URL` in `.env`.

Run the schema file in the database:

```bash
psql -d <your_database_name> -f database/schema.sql
```

The application also uses an SSL PostgreSQL pool with certificate verification. Use a database connection that works with this setting.

### 5. Start the development server

```bash
npm run dev
```

The default URL is `http://localhost:5000` because `.env.example` sets `PORT=5000`.

Available npm scripts:

- `npm run dev` starts the server with file watching.
- `npm run build` compiles TypeScript into `dist/`.
- `npm start` runs the compiled server from `dist/index.js`.
- `npm run typecheck` checks TypeScript without writing output.
- `npm test` runs the ID tests.

## Environment Variables

Use `.env.example` as a template. Do not place real secrets in the repository.

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string used by the `pg` connection pool. |
| `JWT_SECRET` | Yes | Secret used to sign and verify JWT tokens. Use a private value. |
| `JWT_EXPIRES_IN` | Yes | Token lifetime, such as `1d`. |
| `PORT` | Yes | HTTP port for the Express server. It must be a whole number from 1 to 65535. |

Example names only:

```env
DATABASE_URL=<your_postgresql_connection_string>
JWT_SECRET=<your_private_jwt_secret>
JWT_EXPIRES_IN=1d
PORT=5000
```

## API Documentation

All API paths start with:

```text
/api/v1
```

For protected endpoints, send the JWT in the `Authorization` header:

```text
Authorization: Bearer <jwt_token>
```

A token is returned by the login endpoint. Protected requests also need `Accept: application/json`. Requests with a JSON body also need `Content-Type: application/json`.

### 1. Register a user

- **Method:** `POST`
- **URL:** `/api/v1/auth/signup`
- **Access:** Public
- **Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Body:**

```json
{
  "name": "Adnan Rafi",
  "email": "rafi@example.com",
  "password": "A-private-password",
  "role": "attendee"
}
```

`role` is optional and defaults to `attendee`. It must be `attendee` or `organizer`.

Successful response, HTTP `201`:

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "id": 1,
    "name": "Adnan Rafi",
    "email": "rafi@example.com",
    "role": "attendee",
    "created_at": "2026-12-13T10:00:00.000Z",
    "updated_at": "2026-12-13T10:00:00.000Z"
  }
}
```

Important errors:

- `400 Validation Error` for missing fields, invalid email, invalid role, or unsupported fields.
- `409 Email is already registered` if the email exists.

### 2. Log in

- **Method:** `POST`
- **URL:** `/api/v1/auth/login`
- **Access:** Public
- **Headers:** `Content-Type: application/json`, `Accept: application/json`
- **Body:**

```json
{
  "email": "rafi@example.com",
  "password": "A-private-password"
}
```

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "<jwt_token>",
    "user": {
      "id": 1,
      "name": "Adnan Rafi",
      "email": "rafi@example.com",
      "role": "attendee"
    }
  }
}
```

Important errors:

- `400 Validation Error` for missing fields or invalid email format.
- `401 Invalid email or password` for wrong credentials.

### 3. Create an event

- **Method:** `POST`
- **URL:** `/api/v1/events`
- **Access:** Protected; organizer only
- **Headers:** `Authorization: Bearer <jwt_token>`, `Content-Type: application/json`, `Accept: application/json`
- **Body:**

```json
{
  "title": "TypeScript Workshop",
  "description": "A practical TypeScript workshop",
  "category": "Technology",
  "date": "2026-12-30T10:00:00.000Z",
  "location": "Dhaka",
  "total_seats": 50,
  "price": 500
}
```

Successful response, HTTP `201`:

```json
{
  "success": true,
  "message": "Event created successfully",
  "data": {
    "id": 10,
    "title": "TypeScript Workshop",
    "description": "A practical TypeScript workshop",
    "category": "Technology",
    "date": "2026-12-30T10:00:00.000Z",
    "location": "Dhaka",
    "total_seats": 50,
    "available_seats": 50,
    "price": "500.00",
    "organizer_id": 1,
    "created_at": "2026-12-13T10:00:00.000Z",
    "updated_at": "2026-12-13T10:00:00.000Z"
  }
}
```

Important errors:

- `400 Validation Error` for missing or invalid fields.
- `401 Authentication required` or `401 Invalid token` for a missing or invalid JWT.
- `403 Insufficient permissions` for a non-organizer.

### 4. Get all events or search events

- **Method:** `GET`
- **URL:** `/api/v1/events`
- **Optional search URL:** `/api/v1/events?search=workshop`
- **Access:** Public
- **Headers:** `Accept: application/json`
- **Body:** None

Search looks in event titles and descriptions without case sensitivity.

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Events retrieved successfully",
  "data": [
    {
      "id": 10,
      "title": "TypeScript Workshop",
      "description": "A practical TypeScript workshop",
      "category": "Technology",
      "date": "2026-12-30T10:00:00.000Z",
      "location": "Dhaka",
      "total_seats": 50,
      "available_seats": 50,
      "price": "500.00",
      "organizer_id": 1,
      "created_at": "2026-12-13T10:00:00.000Z",
      "updated_at": "2026-12-13T10:00:00.000Z"
    }
  ]
}
```

Important errors:

- `400 Validation Error` if `search` is not a string.
- `500 Internal server error` for an unexpected server failure.

### 5. Get one event

- **Method:** `GET`
- **URL:** `/api/v1/events/:id`
- **Example:** `/api/v1/events/10`
- **Access:** Public
- **Headers:** `Accept: application/json`
- **Body:** None

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Event retrieved successfully",
  "data": {
    "id": 10,
    "title": "TypeScript Workshop",
    "description": "A practical TypeScript workshop",
    "category": "Technology",
    "date": "2026-12-30T10:00:00.000Z",
    "location": "Dhaka",
    "total_seats": 50,
    "available_seats": 50,
    "price": "500.00",
    "organizer_id": 1,
    "created_at": "2026-12-13T10:00:00.000Z",
    "updated_at": "2026-12-13T10:00:00.000Z",
    "organizer": {
      "id": 1,
      "name": "Adnan Rafi",
      "email": "rafi@example.com"
    }
  }
}
```

Important errors:

- `400 Validation Error` if `id` is not a positive integer.
- `404 Event not found` if the event does not exist.

### 6. Update an event

- **Method:** `PATCH`
- **URL:** `/api/v1/events/:id`
- **Example:** `/api/v1/events/10`
- **Access:** Protected; the event owner must be an organizer
- **Headers:** `Authorization: Bearer <jwt_token>`, `Content-Type: application/json`, `Accept: application/json`
- **Body:** Send at least one supported field.

```json
{
  "title": "Advanced TypeScript Workshop",
  "price": 600
}
```

Supported fields are `title`, `description`, `category`, `date`, `location`, `total_seats`, and `price`.

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Event updated successfully",
  "data": {
    "id": 10,
    "title": "Advanced TypeScript Workshop",
    "description": "A practical TypeScript workshop",
    "category": "Technology",
    "date": "2026-12-30T10:00:00.000Z",
    "location": "Dhaka",
    "total_seats": 50,
    "available_seats": 50,
    "price": "600.00",
    "organizer_id": 1,
    "created_at": "2026-12-13T10:00:00.000Z",
    "updated_at": "2026-12-13T10:05:00.000Z"
  }
}
```

Important errors:

- `400 Validation Error` for an empty body or invalid fields.
- `400 total_seats cannot be less than confirmed tickets sold` if the new seat count is too low.
- `401` for a missing or invalid JWT.
- `403 You do not own this event` for a different organizer or attendee.
- `404 Event not found` if the event does not exist.

### 7. Delete an event

- **Method:** `DELETE`
- **URL:** `/api/v1/events/:id`
- **Example:** `/api/v1/events/10`
- **Access:** Protected; the event owner must be an organizer
- **Headers:** `Authorization: Bearer <jwt_token>`, `Accept: application/json`
- **Body:** None

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Event deleted successfully",
  "data": null
}
```

Important errors:

- `400 Event has confirmed bookings` if confirmed tickets still exist.
- `401` for a missing or invalid JWT.
- `403 You do not own this event` for a different organizer or attendee.
- `404 Event not found` if the event does not exist.

### 8. Book tickets

- **Method:** `POST`
- **URL:** `/api/v1/bookings`
- **Access:** Protected; authenticated users; an organizer cannot book their own event
- **Headers:** `Authorization: Bearer <jwt_token>`, `Content-Type: application/json`, `Accept: application/json`
- **Body:**

```json
{
  "event_id": 10,
  "tickets_booked": 2
}
```

Successful response, HTTP `201`:

```json
{
  "success": true,
  "message": "Tickets booked successfully",
  "data": {
    "id": 20,
    "event_id": 10,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "1000.00",
    "status": "confirmed",
    "created_at": "2026-12-13T10:10:00.000Z",
    "updated_at": "2026-12-13T10:10:00.000Z"
  }
}
```

Important errors:

- `400 Validation Error` for invalid `event_id` or `tickets_booked`.
- `400 Event date has passed` if the event date has passed.
- `400 Insufficient available seats` if too many tickets are requested.
- `401` for a missing or invalid JWT.
- `403 Organizers cannot book their own events` for an owner booking their own event.
- `404 Event not found` if the event does not exist.

### 9. Get current user's bookings

- **Method:** `GET`
- **URL:** `/api/v1/bookings`
- **Access:** Protected; returns bookings for the JWT user
- **Headers:** `Authorization: Bearer <jwt_token>`, `Accept: application/json`
- **Body:** None

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Bookings retrieved successfully",
  "data": [
    {
      "id": 20,
      "event": {
        "id": 10,
        "title": "TypeScript Workshop",
        "date": "2026-12-30T10:00:00.000Z",
        "location": "Dhaka"
      },
      "tickets_booked": 2,
      "total_price": "1000.00",
      "status": "confirmed",
      "created_at": "2026-12-13T10:10:00.000Z"
    }
  ]
}
```

Important errors:

- `401 Authentication required` or `401 Invalid token` for missing or invalid authentication.

### 10. Cancel a booking

- **Method:** `PATCH`
- **URL:** `/api/v1/bookings/:id/cancel`
- **Example:** `/api/v1/bookings/20/cancel`
- **Access:** Protected; only the booking owner can cancel it
- **Headers:** `Authorization: Bearer <jwt_token>`, `Accept: application/json`
- **Body:** None

Successful response, HTTP `200`:

```json
{
  "success": true,
  "message": "Booking cancelled successfully",
  "data": {
    "id": 20,
    "event_id": 10,
    "attendee_id": 2,
    "tickets_booked": 2,
    "total_price": "1000.00",
    "status": "cancelled",
    "created_at": "2026-12-13T10:10:00.000Z",
    "updated_at": "2026-12-13T10:15:00.000Z"
  }
}
```

Important errors:

- `400 Validation Error` if `id` is not a positive integer.
- `400 Event date has already passed` if the event date has passed.
- `401` for a missing or invalid JWT.
- `403 You can only cancel your own bookings` for another user's booking.
- `404 Booking not found` or `404 Associated event not found`.
- `409 Booking is already cancelled` if the booking was cancelled before.

## Error Responses

Normal API errors use this shape:

```json
{
  "success": false,
  "message": "Error message"
}
```

Validation errors add an `errors` array:

```json
{
  "success": false,
  "message": "Validation Error",
  "errors": [
    {
      "field": "email",
      "message": "Must be a valid email address"
    }
  ]
}
```

Main status codes:

- `400` means the request or field value is invalid.
- `401` means authentication is missing or the token is invalid.
- `403` means the authenticated user cannot perform the action.
- `404` means the route or resource was not found.
- `409` means there is a conflict, such as a duplicate email or repeated cancellation.
- `500` means the server had an unexpected error.

## Interview Video

[https://youtu.be/-7uQ2KwfvNI](https://youtu.be/-7uQ2KwfvNI)
