import { setup as setupBookings } from "./booking.js";
import { db } from "./db.js";



let ready: Promise<unknown> | undefined;
export const setup = () => (ready ??= db.query(`
  CREATE TABLE IF NOT EXISTS areas (key text PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS cinemas (id bigint PRIMARY KEY, name text NOT NULL,
    lat double precision NOT NULL, lon double precision NOT NULL);
  CREATE TABLE IF NOT EXISTS shows (id serial PRIMARY KEY, cinema_id bigint NOT NULL REFERENCES cinemas(id),
    movie_id integer NOT NULL, starts_at timestamptz NOT NULL, price integer NOT NULL,
    UNIQUE (cinema_id, movie_id, starts_at));
`).catch((e) => { ready = undefined; throw e; }));

const MIRRORS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
let blockedUntil = 0;

// ek server fail ho to doosra; dono fail hon to 10 minute tak dobara intezaar nahi
async function findCinemas(query: string): Promise<any[] | null> {
  if (Date.now() < blockedUntil) return null;
  for (const url of MIRRORS) {
    try {
      const res = await fetch(url, {
        method: "POST", body: new URLSearchParams({ data: query }),
        headers: { "User-Agent": "SeatVerse-student-project/1.0" }, signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return ((await res.json()) as { elements: any[] }).elements;
    } catch (error) {
      console.error(`Map service failed (${url}): ${(error as Error).message}`);
    }
  }
  blockedUntil = Date.now() + 10 * 60_000;
  return null;
}

// saaf "Demo" naam wale hall, taaki koi inhe asli na samjhe. Negative id = demo
async function addDemoHalls(lat: number, lon: number) {
  const base = Math.round((lat + 90) * 100) * 100_000 + Math.round((lon + 180) * 100);
  for (let i = 1; i <= 3; i++)
    await db.query("INSERT INTO cinemas VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING",
      [-(base * 10 + i), `Demo Cinema ${i} (sample hall)`, lat + i * 0.008, lon - i * 0.006]);
}

// Asli cinema halls OpenStreetMap se. Har ilake ke liye ek hi baar, phir database se
async function importCinemas(lat: number, lon: number) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if ((await db.query("SELECT 1 FROM areas WHERE key = $1", [key])).rowCount) return;
  const query = `[out:json][timeout:20];nwr["amenity"="cinema"](around:15000,${lat},${lon});out center 40;`;
  const elements = await findCinemas(query);
  if (!elements) return addDemoHalls(lat, lon); // map service ne mana kiya
  for (const e of elements) {
    const at = e.center ?? e;
    if (!e.tags?.name) continue;
    await db.query("INSERT INTO cinemas VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING",
      [e.id, e.tags.name, at.lat, at.lon]);
  }
  await db.query("INSERT INTO areas VALUES ($1) ON CONFLICT DO NOTHING", [key]);
}

const SLOTS = ["09:30", "11:15", "13:00", "14:45", "16:30", "18:15", "20:00", "21:45"];
const istDate = (plusDays: number) =>
  new Date(Date.now() + 5.5 * 3600_000 + plusDays * 86_400_000).toISOString().slice(0, 10);

export async function showsFor(movieId: number, lat: number, lon: number, day: number) {
  await setup();
  await setupBookings();
  await importCinemas(lat, lon);
  // sabse paas ke 8 cinema (chhote ilake ke liye seedha doori ka andaaza kaafi)
  const { rows: cinemas } = await db.query(
    `SELECT id, name, lat, lon FROM cinemas
     WHERE abs(lat - $1) < 0.15 AND abs(lon - $2) < 0.15
     ORDER BY power(lat - $1, 2) + power((lon - $2) * cos(radians($1)), 2) LIMIT 8`, [lat, lon]);

  const date = istDate(day);
  const real = cinemas.filter((c) => Number(c.id) > 0); // asli mil gaye to demo mat dikhao
  const result = [];
  for (const c of real.length ? real : cinemas) {
    // DEMO timings: asli showtime nahi hain
    const seed = Math.abs(Number(c.id)) + movieId;
    for (let i = 0; i < 4; i++)
      await db.query(
        `INSERT INTO shows (cinema_id, movie_id, starts_at, price) VALUES ($1,$2,$3,$4)
         ON CONFLICT DO NOTHING`,
        [c.id, movieId, `${date}T${SLOTS[(seed + i * 2) % SLOTS.length]}:00+05:30`, 150 + (seed % 4) * 50]);
    const { rows: shows } = await db.query(
      `SELECT id, starts_at, price, 140 - (SELECT count(*) FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
         WHERE bs.show_id = shows.id AND (b.status = 'confirmed' OR b.expires_at > now()))::int AS seats_left
       FROM shows WHERE cinema_id = $1 AND movie_id = $2
       AND starts_at > now() AND (starts_at AT TIME ZONE 'Asia/Kolkata')::date = $3 ORDER BY starts_at`,
      [c.id, movieId, date]);
    result.push({ id: c.id, name: c.name, lat: c.lat, lon: c.lon, shows });
  }
  return result;
}
