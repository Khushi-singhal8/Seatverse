import { useEffect, useRef, useState } from "react";
import { getJson, youtube, type Details, type Movie } from "./api";

// 3D coverflow: beech wala card saamne, baaki gole mein peeche
export default function Hero({ movies }: { movies: Movie[] }) {
  const list = movies.filter((m) => m.poster).slice(0, 12);
  const n = list.length;
  const [active, setActive] = useState(0);
  const [inside, setInside] = useState(false);
  const [preview, setPreview] = useState(false);
  const [trailer, setTrailer] = useState<string | null>(null);
  const swipe = useRef(0);
  const front = list[active];
  const go = (by: number) => setActive((a) => (a + by + n) % n);

  useEffect(() => {
    if (inside || n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => go(1), 3000);
    return () => clearInterval(id);
  }, [inside, n]);

  // beech wale card par mouse ho to usi mein trailer
  useEffect(() => {
    setTrailer(null);
    if (!preview || !front) return;
    let alive = true;
    const id = setTimeout(() => getJson<Details>(`/api/movies/${front.id}`).then((d) => alive && setTrailer(d.trailer)).catch(() => {}), 300);
    return () => { alive = false; clearTimeout(id); };
  }, [preview, front?.id]);

  if (!front) return null;
  return (
    <section className="gallery" aria-label="Featured movies"
      onPointerEnter={(e) => e.pointerType === "mouse" && setInside(true)}
      onPointerLeave={() => { setInside(false); setPreview(false); }}
      onPointerDown={(e) => (swipe.current = e.clientX)}
      onPointerUp={(e) => { const dx = e.clientX - swipe.current; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
      <div className="flow">
        {list.map((m, i) => {
          let d = (i - active + n) % n;
          if (d > n / 2) d -= n;
          const far = Math.abs(d);
          return (
            <a key={m.id} className="glass" href={`#movie-${m.id}`} draggable={false} tabIndex={far > 2 ? -1 : 0}
              style={{
                transform: `translateX(calc(${d} * var(--gap))) translateZ(${d ? -far * 130 : 60}px) rotateY(${-d * 20}deg)`,
                opacity: far > 3 ? 0 : 1 - far * 0.18, zIndex: 20 - far, pointerEvents: far > 3 ? "none" : "auto",
              }}
              onPointerEnter={(e) => e.pointerType === "mouse" && setPreview(d === 0)}>
              <img src={m.poster!} alt="" draggable={false} />
              {d === 0 && trailer && <iframe src={youtube(trailer, true)} title="Trailer" allow="autoplay" />}
              <span>
                <small>{m.rating ? `★ ${m.rating}` : "New release"} · {m.language.toUpperCase()}</small>
                <b>{m.title}</b>
              </span>
            </a>
          );
        })}
      </div>
      <div className="podium" />
      <div className="pill">
        <button onClick={() => go(-1)} aria-label="Previous movie">‹</button>
        <a href={`#movie-${front.id}`}>▶ Trailer and tickets</a>
        <button onClick={() => go(1)} aria-label="Next movie">›</button>
      </div>
      <div className="dots">{list.map((m, i) => <i key={m.id} className={i === active ? "on" : ""} />)}</div>
    </section>
  );
}
