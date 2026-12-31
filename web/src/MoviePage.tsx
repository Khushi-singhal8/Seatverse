import { useEffect, useState, type PointerEvent } from "react";
import { getJson, youtube, type Details, type Person } from "./api";
import Showtimes from "./Showtimes";

const Score = ({ rating }: { rating: number | null }) => (
  <span className="score" style={{ "--p": `${(rating ?? 0) * 10}%` } as React.CSSProperties}><b>{rating ?? "–"}</b></span>
);

// poster mouse ke saath 3D mein jhukta hai
function tilt(e: PointerEvent<HTMLElement>) {
  const b = e.currentTarget.getBoundingClientRect();
  const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
  e.currentTarget.style.transform = `perspective(700px) rotateY(${x * 22}deg) rotateX(${-y * 22}deg)`;
}

// photo aur naam wali aage-peeche khisakne wali patti
function People({ title, list }: { title: string; list: Person[] }) {
  if (!list?.length) return null;
  return (
    <div className="people">
      <h3>{title}</h3>
      <ul tabIndex={0} aria-label={title}>
        {list.map((p, i) => (
          <li key={`${p.id}-${i}`}>
            {p.photo ? <img src={p.photo} alt="" loading="lazy" /> : <span aria-hidden="true">{p.name[0]}</span>}
            <b>{p.name}</b>
            <small>{p.role}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function MoviePage({ id }: { id: number }) {
  const [movie, setMovie] = useState<Details>();
  const [error, setError] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    getJson<Details>(`/api/movies/${id}`).then(setMovie).catch(() => setError(true));
  }, [id]);

  return (
    <section className="movie">
      <a className="back" href="#">← All movies</a>
      {error && <p>Could not load this movie.</p>}
      {!movie && !error && <p>Loading…</p>}
      {movie && (
        <>
          <div className="stagebox">
            {movie.backdrop && <img className="backdrop" src={movie.backdrop} alt="" />}
            {movie.trailer
              ? <div className="player"><iframe src={youtube(movie.trailer, false)} title="Trailer" allow="autoplay; fullscreen" allowFullScreen /></div>
              : <p className="notrailer">No trailer on TMDB.{" "}
                  <a className="back" target="_blank" rel="noreferrer"
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${movie.title} official trailer`)}`}>Search on YouTube</a></p>}
          </div>

          <People title="Cast" list={movie.cast} />
          <People title="Crew" list={movie.crew} />

          <div className="detail">
            {movie.poster && <img className="bigposter" src={movie.poster} alt={movie.title}
              onPointerMove={tilt} onPointerLeave={(e) => (e.currentTarget.style.transform = "")} />}
            <div>
              <h2>{movie.title}</h2>
              <div className="meta">
                <Score rating={movie.rating} />
                <span>{movie.rating ? "TMDB rating" : "Not rated yet"}</span>
              </div>
              <div className="chips">
                {movie.minutes && <span>⏱ {Math.floor(movie.minutes / 60)}h {movie.minutes % 60}m</span>}
                <span>{movie.language.toUpperCase()}</span>
                {movie.released && <span>📅 {movie.released}</span>}
                {movie.genres.map((g) => <span key={g}>{g}</span>)}
              </div>
              <h3>Story</h3>
              <p>{movie.overview || "No story summary yet."}</p>
              <button onClick={() => document.querySelector(".shows")?.scrollIntoView({ behavior: "smooth" })}>🎟 Book tickets</button>
            </div>
          </div>
          <Showtimes movie={movie} />
        </>
      )}
    </section>
  );
}
