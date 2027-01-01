// TMDB key sahi hai ya nahi, ye check karta hai
const key = process.env.TMDB_API_KEY;
const res = await fetch(`https://api.tmdb.org/3/movie/now_playing?region=IN&api_key=${key}`);
if (!res.ok) {
  console.log(res.status === 401 ? "Key galat hai. .env check karein." : `Error: ${res.status}`);
  process.exit(1);
}
const data = await res.json();
console.log("Key sahi hai. India mein abhi chal rahi kuch movies:");
for (const movie of data.results.slice(0, 5)) console.log(" -", movie.title);
