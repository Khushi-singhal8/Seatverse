// 50 log ek hi seat ek saath maangte hain. Sirf 1 ko milni chahiye. Server chalu hona chahiye.
import { createHash, randomBytes } from "node:crypto";
import { db } from "../src/db.js";

const show = (await db.query("SELECT id FROM shows WHERE starts_at > now() LIMIT 1")).rows[0];
if (!show) throw new Error("Pehle app mein kisi movie ke theatres kholiye");

const tokens: string[] = [], users: number[] = [];
for (let i = 0; i < 50; i++) {
  const token = randomBytes(32).toString("hex");
  const { rows } = await db.query("INSERT INTO users (name, email, password) VALUES ('race', $1, 'x') RETURNING id",
    [`race-${token.slice(0, 12)}@test.local`]);
  await db.query("INSERT INTO sessions VALUES ($1, $2, now() + interval '5 minutes')",
    [createHash("sha256").update(token).digest("hex"), rows[0].id]);
  tokens.push(token); users.push(rows[0].id);
}
try {
  const status = await Promise.all(tokens.map((t) => fetch("http://localhost:4100/api/bookings", {
    method: "POST", headers: { "Content-Type": "application/json", Cookie: `sid=${t}` },
    body: JSON.stringify({ showId: show.id, seats: [139] }),
  }).then((r) => r.status)));
  const count = (s: number) => status.filter((x) => x === s).length;
  console.log(`Seat mili: ${count(201)}, mana hui: ${count(409)}, errors: ${50 - count(201) - count(409)}`);
} finally {
  await db.query("DELETE FROM users WHERE id = ANY($1)", [users]); // test data saaf
  await db.end();
}
