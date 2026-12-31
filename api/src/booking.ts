import { randomBytes } from "node:crypto";
import { Router, json, type Request, type Response } from "express";
import { currentUser, setup as setupUsers } from "./auth.js";
import { db } from "./db.js";
import { seatsChanged } from "./live.js";
import { movie } from "./tmdb.js";

let ready: Promise<unknown> | undefined;
export const setup = () => (ready ??= setupUsers().then(() => db.query(`
  CREATE TABLE IF NOT EXISTS bookings (id serial PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    show_id integer NOT NULL REFERENCES shows(id), total integer NOT NULL,
    status text NOT NULL DEFAULT 'held', expires_at timestamptz NOT NULL, created_at timestamptz DEFAULT now());
  CREATE TABLE IF NOT EXISTS booking_seats (show_id integer NOT NULL, seat integer NOT NULL,
    booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    PRIMARY KEY (show_id, seat));
  ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket text UNIQUE;
`)).catch((e) => { ready = undefined; throw e; }));
// PRIMARY KEY (show_id, seat): database khud ek seat do baar nahi banne dega

export const booking = Router();
booking.use(json({ limit: "5kb" }));

const safe = (fn: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try { await setup(); await fn(req, res); }
  catch (error) { console.error((error as Error).message); res.status(500).json({ error: "Something went wrong on the server." }); }
};
const id = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : 0; };

booking.get("/shows/:id/seats", safe(async (req, res) => {
  const { rows } = await db.query(
    `SELECT s.seat FROM booking_seats s JOIN bookings b ON b.id = s.booking_id
     WHERE s.show_id = $1 AND (b.status = 'confirmed' OR b.expires_at > now())`, [id(req.params.id)]);
  res.json(rows.map((r) => r.seat));
}));

booking.post("/bookings", safe(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return void res.status(401).json({ error: "Please log in first." });
  const showId = id(req.body?.showId);
  const seats: number[] = Array.isArray(req.body?.seats) ? [...new Set<number>(req.body.seats)] : [];
  if (!showId || seats.length < 1 || seats.length > 6 || !seats.every((s) => Number.isInteger(s) && s >= 0 && s < 140))
    return void res.status(400).json({ error: "Choose 1 to 6 valid seats." });

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    // daam server ke database se, browser par bharosa nahi
    const show = (await client.query("SELECT price FROM shows WHERE id = $1 AND starts_at > now()", [showId])).rows[0];
    if (!show) { await client.query("ROLLBACK"); return void res.status(404).json({ error: "This show is no longer available." }); }
    // expire ho chuke holds, aur isi user ka purana hold hatao
    await client.query(
      "DELETE FROM bookings WHERE show_id = $1 AND status = 'held' AND (expires_at <= now() OR user_id = $2)",
      [showId, user.id]);
    const made = (await client.query(
      `INSERT INTO bookings (user_id, show_id, total, expires_at)
       VALUES ($1,$2,$3, now() + interval '5 minutes') RETURNING id, total, expires_at`,
      // rows A-C Silver, D-G Gold (+50), H-J Platinum (+100)
      [user.id, showId, seats.reduce((sum, s) => sum + show.price + (s < 42 ? 0 : s < 98 ? 50 : 100), 0)])).rows[0];
    await client.query(
      "INSERT INTO booking_seats (show_id, seat, booking_id) SELECT $1, unnest($2::int[]), $3",
      [showId, seats.sort((a, b) => a - b), made.id]);
    await client.query("COMMIT");
    seatsChanged(showId);
    res.status(201).json(made);
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as { code?: string }).code === "23505")
      return void res.status(409).json({ error: "Someone just took one of those seats. Please choose another." });
    throw error;
  } finally {
    client.release();
  }
}));

booking.post("/bookings/:id/confirm", safe(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return void res.status(401).json({ error: "Please log in first." });
  const { rowCount, rows } = await db.query(
    "UPDATE bookings SET status = 'confirmed', ticket = $3 WHERE id = $1 AND user_id = $2 AND status = 'held' AND expires_at > now() RETURNING show_id",
    [id(req.params.id), user.id, randomBytes(16).toString("hex")]);
  if (!rowCount) return void res.status(410).json({ error: "Your hold expired. Please choose seats again." });
  seatsChanged(rows[0].show_id);
  res.json({ ok: true });
}));

booking.delete("/bookings/:id", safe(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return void res.status(401).json({ error: "Please log in first." });
  const gone = await db.query("DELETE FROM bookings WHERE id = $1 AND user_id = $2 AND status = 'held' RETURNING show_id", [id(req.params.id), user.id]);
  if (gone.rowCount) seatsChanged(gone.rows[0].show_id);
  res.json({ ok: true });
}));

// sirf apni confirmed tickets
booking.get("/tickets", safe(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return void res.status(401).json({ error: "Please log in first." });
  const { rows } = await db.query(
    `SELECT b.id, b.total, b.ticket, s.movie_id, s.starts_at, c.name AS cinema,
       array_agg(bs.seat ORDER BY bs.seat) AS seats
     FROM bookings b JOIN shows s ON s.id = b.show_id JOIN cinemas c ON c.id = s.cinema_id
     JOIN booking_seats bs ON bs.booking_id = b.id
     WHERE b.user_id = $1 AND b.status = 'confirmed' AND b.ticket IS NOT NULL
     GROUP BY b.id, s.id, c.id ORDER BY s.starts_at DESC LIMIT 20`, [user.id]);
  res.json(await Promise.all(rows.map(async (r) => ({
    ...r, title: (await movie(r.movie_id).catch(() => null))?.title ?? "Movie",
  }))));
}));
