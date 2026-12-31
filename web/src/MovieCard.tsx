import { useEffect, useState, type PointerEvent } from "react";
import { getJson, youtube, type Details, type Movie } from "./api";

export default function MovieCard({ movie }: { movie: Movie }) {
  const [hover, setHover] = useState(false);
  // undefined = load ho raha hai, null = trailer nahi
  const [trailer, setTrailer] = useState<string | null>();

  // data turant maango, taaki 0.3 second baad trailer taiyaar mile
  useEffect(() => {
    if (!hover) return setTrailer(undefined);
    let alive = true, timer = 0;
    const started = Date.now();
    getJson<Details>(`/api/movies/${movie.id}`)
      .then((d) => {
        if (alive) timer = window.setTimeout(() => setTrailer(d.trailer), Math.max(0, 300 - (Date.now() - started)));
      })
      .catch(() => alive && setTrailer(null));
    return () => { alive = false; clearTimeout(timer); };
  }, [hover, movie.id]);

  function move(e: PointerEvent<HTMLElement>) {
    if (e.pointerType === "mouse") setHover(true);
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5, y = (e.clientY - box.top) / box.height - 0.5;
    e.currentTarget.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg) scale(1.05)`;
  }

  return (
    <a className="card" href={`#movie-${movie.id}`} onPointerMove={move}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={(e) => { e.currentTarget.style.transform = ""; setHover(false); }}>
      <div className="poster">
        {movie.poster ? <img src={movie.poster} alt="" loading="lazy" /> : <span>No poster</span>}
        {hover && !trailer && <b className="badge">{trailer === null ? "No trailer yet" : "Loading trailer…"}</b>}
        {hover && trailer && <iframe src={youtube(trailer, true)} title={`${movie.title} trailer`} allow="autoplay" tabIndex={-1} />}
      </div>
      <h2>{movie.title}</h2>
      <p>{movie.rating ? `★ ${movie.rating}/10` : "Not rated yet"} · {movie.language.toUpperCase()}</p>
    </a>
  );
}
