// TMDB se baat sirf server karta hai, taaki key browser tak na pahunche
export type Movie = { id: number; title: string; poster: string | null; language: string; released: string; rating: number | null };
export type Details = Movie & { overview: string; minutes: number | null; genres: string[]; trailer: string | null; backdrop: string | null; cast: Person[]; crew: Person[] };
export type Person = { id: number; name: string; role: string; photo: string | null };

let cache: { until: number; data: Promise<Movie[]> } | undefined;

async function tmdb(path: string): Promise<any> {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY is missing in .env");
  const join = path.includes("?") ? "&" : "?";
  const res = await fetch(`https://api.tmdb.org/3${path}${join}api_key=${key}`,
    { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

const toMovie = (m: any): Movie => ({
  id: m.id, title: m.title, language: m.original_language, released: m.release_date,
  rating: m.vote_count > 0 ? Math.round(m.vote_average * 10) / 10 : null, // votes nahi to rating nahi
  poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : null,
});

// pehle 3 pages, duplicate hata kar
const load = async (): Promise<Movie[]> => {
  const first = await tmdb("/movie/now_playing?region=IN&page=1");
  const rest = await Promise.all([2, 3].filter((p) => p <= first.total_pages)
    .map((p) => tmdb(`/movie/now_playing?region=IN&page=${p}`)));
  const all: Movie[] = [first, ...rest].flatMap((r) => r.results).map(toMovie);
  return [...new Map(all.map((m) => [m.id, m])).values()];
};

const details = new Map<number, { until: number; data: Promise<Details> }>();

// ek movie ki poori jaankari + YouTube trailer, 1 ghanta cache
export function movie(id: number) {
  const hit = details.get(id);
  if (hit && hit.until > Date.now()) return hit.data;
  const data = tmdb(`/movie/${id}?append_to_response=videos,credits&include_video_language=en,hi,ta,te,ml,kn,mr,bn,pa,gu,or,as,ur,ja,ko,zh,cn,th,fr,es,de,null`).then((m) => {
    const videos = (m.videos?.results ?? []).filter((v: any) => v.site === "YouTube");
    const trailer = videos.find((v: any) => v.type === "Trailer") ?? videos.find((v: any) => v.type === "Teaser");
    const person = (x: any, role: string): Person => ({ id: x.id, name: x.name, role,
      photo: x.profile_path ? `https://image.tmdb.org/t/p/w185${x.profile_path}` : null });
    const cast: Person[] = (m.credits?.cast ?? []).slice(0, 15).map((x: any) => person(x, x.character));
    // crew mein sirf mukhya kaam; ek insaan ek hi baar
    const jobs = ["Director", "Screenplay", "Writer", "Story", "Producer", "Original Music Composer", "Director of Photography", "Editor"];
    const crew = new Map<number, Person>();
    for (const job of jobs)
      for (const x of (m.credits?.crew ?? []).filter((c: any) => c.job === job)) {
        const had = crew.get(x.id);
        if (had) had.role += `, ${job}`;
        else crew.set(x.id, person(x, job));
      }
    return { cast, crew: [...crew.values()].slice(0, 10), ...toMovie(m), overview: m.overview, minutes: m.runtime || null,
      genres: m.genres.map((g: any) => g.name), trailer: trailer?.key ?? null,
      backdrop: m.backdrop_path ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}` : null };
  });
  details.set(id, { until: Date.now() + 3600_000, data });
  data.catch(() => details.delete(id));
  return data;
}

// 30 minute cache
export function nowPlaying() {
  if (!cache || cache.until < Date.now()) {
    const data = load();
    cache = { until: Date.now() + 30 * 60_000, data };
    data.catch(() => { cache = undefined; });
  }
  return cache.data;
}
