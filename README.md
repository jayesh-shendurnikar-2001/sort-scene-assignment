# 🎫 Event Ticket Booking System

A full-stack MERN application for event ticket booking with real-time seat reservation, countdown timers, and atomic double-booking prevention.

Built with **Node.js + Express + MongoDB** on the backend and **React + Vite** on the frontend.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [How to Run](#how-to-run)
- [API Endpoints](#api-endpoints)
- [Running Tests](#running-tests)
- [Design Decisions](#design-decisions)
- [Assumptions](#assumptions)

---

## Features

- **User Authentication** — Register and login with JWT-based auth
- **Event Listing** — Browse all available events with live seat availability counts
- **Interactive Seat Grid** — Color-coded seats (available / reserved / booked) with multi-select
- **10-Minute Reservation** — Reserve seats with a live countdown timer; seats auto-release on expiry
- **Booking Confirmation** — Confirm reserved seats before the timer runs out
- **Reservation Persistence** — Active reservations survive logout/login cycles
- **Double-Booking Prevention** — Atomic MongoDB operations prevent race conditions
- **Responsive Design** — Works on desktop, tablet, and mobile screens

---

## Tech Stack

| Layer      | Technology                                    |
|------------|-----------------------------------------------|
| Backend    | Node.js, Express.js, MongoDB (Mongoose)       |
| Frontend   | React 19, Vite 6                              |
| Auth       | JWT (jsonwebtoken), bcryptjs                  |
| Styling    | Vanilla CSS (glassmorphism, custom design tokens) |
| Fonts      | Google Fonts — Outfit (headings), Inter (body)|

---

## Project Structure

```
├── backend/
│   ├── src/
│   │   ├── middleware/
│   │   │   └── auth.js              # JWT authentication middleware
│   │   ├── models/
│   │   │   ├── Booking.js           # Confirmed booking schema
│   │   │   ├── Event.js             # Event schema (name, date, venue, seats)
│   │   │   ├── Reservation.js       # Temporary reservation schema with expiry
│   │   │   ├── Seat.js              # Seat schema (status: available/reserved/booked)
│   │   │   └── User.js              # User schema with hashed passwords
│   │   ├── src-routes/
│   │   │   ├── auth.js              # POST /register, POST /login, GET /me
│   │   │   ├── bookings.js          # POST /bookings — confirm reservation
│   │   │   ├── events.js            # GET /events, GET /events/:id
│   │   │   └── reserve.js           # GET /reserve/active, POST /reserve
│   │   ├── utils/
│   │   │   ├── asyncHandler.js      # Express async error wrapper
│   │   │   ├── cleanup.js           # Expired reservation cleanup
│   │   │   ├── seed.js              # Database seeder (3 sample events)
│   │   │   └── validation.js        # Input normalization helpers
│   │   ├── server.js                # Express app entry point
│   │   └── test_flow.js             # Automated integration tests
│   ├── .env                         # Environment variables
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx                  # Main React application (all components)
│   │   ├── api.js                   # Fetch wrapper with JWT auth headers
│   │   ├── main.jsx                 # React DOM entry point
│   │   └── styles.css               # Full application stylesheet
│   ├── index.html                   # HTML shell with Google Fonts
│   ├── vite.config.js               # Vite dev server configuration
│   ├── .env                         # Frontend environment variables
│   └── package.json
│
├── package.json                     # Root: concurrently runs both servers
└── README.md
```

---

## How to Run

### Prerequisites

- **Node.js** v18 or higher
- **MongoDB** running locally on the default port (`27017`)

### 1. Install Dependencies

```bash
npm install
npm run install:all
```

### 2. Configure Environment

Default `.env` files are already provided. Adjust if needed:

**`backend/.env`**
```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/ticket-booking
JWT_SECRET=dev-secret-key-123456789
CLIENT_ORIGIN=http://localhost:5173
```

**`frontend/.env`**
```env
VITE_API_URL=http://localhost:5000/api
```

### 3. Start Both Servers

```bash
npm run dev
```

This runs backend and frontend concurrently:
- **Backend API** → `http://localhost:5000`
- **Frontend UI** → `http://localhost:5173`

> **Note:** If port 5173 is busy, Vite will auto-select the next available port. The backend CORS config accepts any `localhost` origin.

The database is automatically seeded with 3 sample events on first startup.

---

## API Endpoints

All authenticated endpoints require a header: `Authorization: Bearer <JWT_TOKEN>`

### Authentication

| Method | Endpoint             | Auth | Description                          |
|--------|----------------------|------|--------------------------------------|
| POST   | `/api/auth/register` | No   | Create a new user account            |
| POST   | `/api/auth/login`    | No   | Login and receive a JWT token        |
| GET    | `/api/auth/me`       | Yes  | Get the current authenticated user   |

### Events

| Method | Endpoint            | Auth | Description                              |
|--------|---------------------|------|------------------------------------------|
| GET    | `/api/events`       | No   | List all events with available seat counts |
| GET    | `/api/events/:id`   | No   | Get event details with full seat grid    |

### Reservations & Bookings

| Method | Endpoint               | Auth | Description                                    |
|--------|------------------------|------|------------------------------------------------|
| GET    | `/api/reserve/active`  | Yes  | Get user's active reservation for an event     |
| POST   | `/api/reserve`         | Yes  | Reserve available seats for 10 minutes         |
| POST   | `/api/bookings`        | Yes  | Confirm a reservation and mark seats as booked |

#### Request/Response Examples

**Reserve Seats**
```json
POST /api/reserve
{
  "eventId": "665abc123...",
  "seatNumbers": ["A1", "A2", "A3"]
}
// → 201: { reservation: { _id, userId, eventId, seatNumbers, expiresAt } }
// → 409: { message: "Some seats are no longer available: A2" }
```

**Confirm Booking**
```json
POST /api/bookings
{
  "reservationId": "665def456..."
}
// → 201: { booking: { _id, userId, eventId, seatNumbers } }
// → 409: { message: "Reservation expired or not found" }
```

---

## Running Tests

The project includes an automated integration test script that validates the full booking flow, including race conditions.

```bash
cd backend
node src/test_flow.js
```
---

## Design Decisions

### 1. Double-Booking Prevention (Atomic Operations)

Instead of using database-level transactions or pessimistic locks, double-booking is prevented through **conditional atomic MongoDB updates**:

1. `Seat.updateMany()` is called with the filter `{ status: 'available' }` for all requested seats
2. If a concurrent request already reserved any of the seats, `modifiedCount` will not match the number of requested seats
3. On mismatch, the API **immediately rolls back** any seats that were partially reserved by this request (using the unique `reservationId`), and returns a `409 Conflict` with the list of unavailable seats

**Why this approach?**
- Zero-leak guarantee: every code path either fully reserves or fully rolls back
- No database locks means no contention bottleneck under high concurrency
- Simpler than multi-document transactions while being equally safe for this use case

### 2. Reservation Expiry & Cleanup

- Each reservation has an `expiresAt` timestamp set to **10 minutes** in the future
- A `cleanupExpiredReservations()` utility runs **before every read and write** operation (event listing, seat fetching, reserving, booking)
- It finds all expired reservations, resets their seats to `available`, and deletes the reservation documents
- When confirming a booking, the API verifies `expiresAt > now` — expired reservations are rejected with `409`

### 3. Reservation Persistence Across Sessions

- The `GET /api/reserve/active?eventId=X` endpoint allows the frontend to restore a user's active reservation after logout/login
- On page load, the frontend checks for active reservations and restores the countdown timer and "Confirm Booking" button if one exists

### 4. Frontend Architecture

- **Component-based**: `AuthPanel`, `EventList`, `SeatGrid`, `Countdown`, `BookingFlow`, and root `App`
- **State management**: React Hooks (`useState`, `useEffect`, `useMemo`) — no external state library needed for this scope
- **API layer**: Centralized `api()` fetch wrapper that auto-attaches JWT tokens and handles errors
- **Responsive CSS**: Three breakpoints (960px, 768px, 480px) adapt the layout from desktop grid to mobile stack

### 5. Seat Numbering

Seats are generated with row-letter + column-number format (A1–A8, B1–B8, etc.) in a grid of 8 columns. This maps naturally to the CSS grid layout on the frontend.

---

## Assumptions

1. **Single event reservation at a time** — A user can have one active reservation per event. Creating a new reservation for the same event while one is active requires the first to expire or be confirmed.
2. **No payment integration** — The "Confirm Booking" step is the final action. No payment gateway is involved.
3. **Local MongoDB** — The application expects MongoDB to be running on `localhost:27017`. No cloud database (Atlas) is configured by default.
4. **Development JWT secret** — The `.env` file ships with a hardcoded development secret. In production, this should be replaced with a secure, randomly generated key.
5. **No seat categories/pricing** — All seats are equal. There is no tiered pricing or seat categories.
6. **Auto-seeding** — On first run, the database is populated with 3 sample events. Subsequent starts skip seeding if events already exist.
