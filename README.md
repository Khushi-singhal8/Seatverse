# SeatVerse

Browse movies now showing in India, watch trailers, and pick your seat in a 3D cinema hall.

> Demo app: showtimes, prices and payment are simulated. Tickets are not valid at any cinema.

## Features
- 3D animated intro and a rotating movie gallery
- Trailers, ratings, cast and crew from TMDB
- Real cinema locations from OpenStreetMap, with demo showtimes
- 3D hall with numbered seats, rotating seat block and view from your seat
- 5-minute seat hold; the database prevents double booking
- Simulated payment and QR ticket
- Google sign-in, or email with verification code and password reset

## Tech
React, TypeScript, Three.js (react-three-fiber), Express, PostgreSQL, Vite

## Run locally
Needs Node.js 20.12+ and a PostgreSQL database named `seatverse`.

Copy `api/.env.example` to `api/.env` and fill in your values.

    cd api
    npm install
    npm run dev

In a second terminal:

    cd web
    npm install
    npm run dev

Open http://localhost:5174

## Security
- Passwords are hashed with scrypt; session tokens are stored hashed and sent in HttpOnly cookies
- Google ID tokens are verified on the server
- Parameterised SQL queries and rate limits on login

## Booking concurrency
`PRIMARY KEY (show_id, seat)` with a transaction means only one person can get a seat.
With the server running, `npm run race` (in `api`) sends 50 simultaneous requests for one seat.

## Known limits
- No real payment gateway or theatre integration
- Seat availability updates by polling every 4 seconds
- No automated test suite yet

## Credits
This product uses the TMDB API but is not endorsed or certified by TMDB.
Cinema data © OpenStreetMap contributors.
