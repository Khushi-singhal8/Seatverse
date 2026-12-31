import express from "express";
import { movie, nowPlaying } from "./tmdb.js";

import { showsFor } from "./shows.js";

import { auth } from "./auth.js";
import { booking } from "./booking.js";

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin" });
  next();
});
app.use("/api/auth", auth);
app.use("/api", booking);

app.get("/api/movies", async (_req, res) => {
  try {
    res.json(await nowPlaying());
  } catch (error) {
    console.error((error as Error).message);
    res.status(502).json({ error: "Could not get movies" });
  }
});

app.get("/api/movies/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return void res.status(400).json({ error: "Invalid movie id" });
  try {
    res.json(await movie(id));
  } catch (error) {
    console.error((error as Error).message);
    res.status(502).json({ error: "Could not get movie details" });
  }
});

app.get("/api/shows", async (req, res) => {
  const movieId = Number(req.query.movie), lat = Number(req.query.lat), lon = Number(req.query.lon);
  // sirf India ke andar ke location
  if (!Number.isInteger(movieId) || movieId <= 0 || !(lat > 6 && lat < 38) || !(lon > 68 && lon < 98))
    return void res.status(400).json({ error: "Invalid input" });
  try {
    res.json(await showsFor(movieId, lat, lon, Math.min(6, Math.max(0, Math.trunc(Number(req.query.day) || 0)))));
  } catch (error) {
    console.error(error);
    res.status(502).json({ error: "Could not get theatres" });
  }
});

app.listen(4100, () => console.log("SeatVerse API: http://localhost:4100"));
