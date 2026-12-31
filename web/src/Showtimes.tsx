import { lazy, Suspense, useEffect, useState } from "react";
import { getJson, type Details } from "./api";

const Hall = lazy(() => import("./Hall"));

type Show = { id: number; starts_at: string; price: number; seats_left: number };
type Cinema = { id: string; name: string; lat: number; lon: number; shows: Show[] };

const CITIES: Record<string, [number, number]> = {
  "Delhi": [28.63, 77.22], "Mumbai": [19.08, 72.88], "Bengaluru": [12.97, 77.59], "Kolkata": [22.57, 88.36],
  "Chennai": [13.08, 80.27], "Hyderabad": [17.39, 78.49], "Pune": [18.52, 73.86], "Jaipur": [26.91, 75.79],
  "Lucknow": [26.85, 80.95], "Ghaziabad": [28.67, 77.43],
};
const SLOTS: [string, number, number][] = [["Any time", 0, 24], ["Morning", 0, 12], ["Afternoon", 12, 16], ["Evening", 16, 20], ["Night", 20, 24]];
const IST = "Asia/Kolkata";
const hourOf = (iso: string) => Number(new Date(iso).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: IST }));
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });
// seedhi line mein doori (km)
const km = (a: [number, number], c: Cinema) => Math.hypot((c.lat - a[0]) * 111, (c.lon - a[1]) * 111 * Math.cos(a[0] * Math.PI / 180));

export default function Showtimes({ movie }: { movie: Details }) {
  const [place, setPlace] = useState("Delhi");
  const [mine, setMine] = useState<[number, number]>();
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState(0);
  const [cinemas, setCinemas] = useState<Cinema[]>();
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<{ cinema: string; time: string; price: number; showId: number }>();
  const here = place === "My location" && mine ? mine : CITIES[place] ?? CITIES.Delhi;
  const [lat, lon] = here;

  useEffect(() => {
    let alive = true;
    setCinemas(undefined); setError("");
    getJson<Cinema[]>(`/api/shows?movie=${movie.id}&lat=${lat}&lon=${lon}&day=${day}`)
      .then((c) => alive && setCinemas(c))
      .catch(() => alive && setError("Could not load theatres. Please try again."));
    return () => { alive = false; };
  }, [movie.id, lat, lon, day, chosen === undefined]);

  function locate() {
    navigator.geolocation.getCurrentPosition(
      (p) => { setMine([p.coords.latitude, p.coords.longitude]); setPlace("My location"); },
      () => setError("Could not get your location. Choose a city from the list."));
  }

  const [, from, to] = SLOTS[slot];
  return (
    <div className="shows">
      <h3>Book tickets</h3>
      <div className="summary">
        <b>{movie.title}</b>
        <span>{movie.rating ? `★ ${movie.rating}/10` : "Not rated yet"}</span>
        <span>{movie.language.toUpperCase()}</span>
        {movie.minutes && <span>{Math.floor(movie.minutes / 60)}h {movie.minutes % 60}m</span>}
      </div>

      <div className="dates">
        {Array.from({ length: 7 }, (_, i) => {
          const d = new Date(Date.now() + i * 86_400_000);
          const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { ...o, timeZone: IST });
          return (
            <button key={i} aria-pressed={day === i} onClick={() => setDay(i)}>
              <small>{i === 0 ? "Today" : part({ weekday: "short" })}</small>
              <b>{part({ day: "numeric" })}</b>
              <small>{part({ month: "short" })}</small>
            </button>
          );
        })}
      </div>

      <div className="filters">
        <select value={place} onChange={(e) => setPlace(e.target.value)} aria-label="City">
          {Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
          {mine && <option>My location</option>}
        </select>
        <button onClick={locate}>📍 My location</button>
        {SLOTS.map(([label], i) => <button key={label} aria-pressed={slot === i} onClick={() => setSlot(i)}>{label}</button>)}
      </div>

      <p className="demo">Theatres are real (OpenStreetMap). Showtimes and prices are DEMO data.</p>
      {error && <p>{error}</p>}
      {!cinemas && !error && <p>Finding theatres…</p>}
      {cinemas?.length === 0 && <p>No cinema found here on OpenStreetMap.</p>}

      {cinemas?.map((c) => {
        const shows = c.shows.filter((s) => hourOf(s.starts_at) >= from && hourOf(s.starts_at) < to);
        return (
          <article key={c.id}>
            <header>
              <a className="back" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lon}#map=17/${c.lat}/${c.lon}`}>{c.name}</a>
              <small>{km(here, c).toFixed(1)} km from {place === "My location" ? "you" : "city centre"}</small>
            </header>
            <div className="times">
              {shows.length === 0 && <p>No shows in this time. Try another time or date.</p>}
              {shows.map((s) => (
                <button key={s.id} disabled={s.seats_left === 0} className={s.seats_left < 30 ? "few" : ""}
                  onClick={() => setChosen({ cinema: c.name, time: `${timeOf(s.starts_at)}`, price: s.price, showId: s.id })}>
                  <b>{timeOf(s.starts_at)}</b>
                  <small>₹{s.price}–₹{s.price + 100}</small>
                  <small>{s.seats_left === 0 ? "Sold out" : s.seats_left < 30 ? `Only ${s.seats_left} left` : `${s.seats_left} seats`}</small>
                </button>
              ))}
            </div>
          </article>
        );
      })}
      {chosen && (
        <Suspense fallback={<p>Opening the hall…</p>}>
          <Hall movie={movie} {...chosen} onClose={() => setChosen(undefined)} />
        </Suspense>
      )}
      <p className="demo">Cinema data © OpenStreetMap contributors</p>
    </div>
  );
}
