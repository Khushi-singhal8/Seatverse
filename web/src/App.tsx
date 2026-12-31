import { useCallback, useEffect, useState } from "react";
import Hero from "./Hero";
import Intro from "./Intro";
import { getJson, type Movie } from "./api";
import MovieCard from "./MovieCard";
import AuthBar from "./AuthBar";
import Tickets from "./Tickets";
import MoviePage from "./MoviePage";

const idFromHash = () => Number(location.hash.match(/^#movie-(\d+)$/)?.[1]) || null;

export default function App() {
  const [movies, setMovies] = useState<Movie[]>();
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState(idFromHash);
  const [tickets, setTickets] = useState(location.hash === "#tickets");

  const [intro, setIntro] = useState(true);
  const [query, setQuery] = useState("");
  const done = useCallback(() => setIntro(false), []);

  useEffect(() => {
    getJson<Movie[]>("/api/movies").then(setMovies).catch(() => setError(true));
  }, []);

  // URL ka # badle to page badlo (back button bhi chalta hai)
  useEffect(() => {
    const change = () => { setSelected(idFromHash()); setTickets(location.hash === "#tickets"); };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  return (
    <main>
      {intro && <Intro onDone={done} />}
      <header>
        <AuthBar />
        <h1 className="logo">
          <a href="#" aria-label="SeatVerse home">
            <img src="/logo.svg" alt="" />
            <span>Seat<em>Verse</em></span>
          </a>
        </h1>
        <p>Now showing near you. Bookings are a demo.</p>
      </header>
      {tickets ? <Tickets /> : selected ? <MoviePage key={selected} id={selected} /> : (
        <>
          {error && <p>Could not load movies. Please check that the server is running.</p>}
          {!movies && !error && <p>Loading…</p>}
          {movies && <Hero movies={movies} />}
          <div className="bar">
            <h3 className="title">Now in cinemas</h3>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search movies" aria-label="Movie search" />
          </div>
          <section className="wall">{movies?.filter((m) => m.title.toLowerCase().includes(query.trim().toLowerCase())).map((m) => <MovieCard key={m.id} movie={m} />)}</section>
        </>
      )}
      <footer>This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
    </main>
  );
}
