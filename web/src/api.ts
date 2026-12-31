export type Movie = { id: number; title: string; poster: string | null; language: string; released: string; rating: number | null };
export type Details = Movie & { overview: string; minutes: number | null; genres: string[]; trailer: string | null; backdrop: string | null; cast: Person[]; crew: Person[] };
export type Person = { id: number; name: string; role: string; photo: string | null };

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

// browser awaaz wala autoplay rok sakta hai, isliye hamesha muted shuru karo
export const youtube = (key: string, preview: boolean) =>
  `https://www.youtube-nocookie.com/embed/${key}?autoplay=1&mute=1&playsinline=1&rel=0${preview ? "&controls=0" : ""}`;
