// asli database par chalta hai; test data aakhir mein saaf
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

process.env.PORT = "4199";
const { db } = await import("../src/db.js");
const { setup: setupShows } = await import("../src/shows.js");
const { setup: setupAuth } = await import("../src/auth.js");
const { setup: setupBooking } = await import("../src/booking.js");
await import("../src/index.js");

const url = "http://localhost:4199/api";
const users: number[] = [], tokens: string[] = [];
let show = 0;

before(async () => {
  await setupAuth(); await setupShows(); await setupBooking();
  await db.query("INSERT INTO cinemas VALUES (-1, 'Test', 0, 0) ON CONFLICT DO NOTHING");
  show = (await db.query("INSERT INTO shows (cinema_id, movie_id, starts_at, price) VALUES (-1, 1, now() + interval '1 day', 200) RETURNING id")).rows[0].id;
  for (let i = 0; i < 20; i++) {
    const token = randomBytes(32).toString("hex");
    const { rows } = await db.query("INSERT INTO users (name, email, password, verified) VALUES ('t', $1, 'x', true) RETURNING id", [`${token.slice(0, 16)}@test.local`]);
    await db.query("INSERT INTO sessions VALUES ($1, $2, now() + interval '5 minutes')", [createHash("sha256").update(token).digest("hex"), rows[0].id]);
    users.push(rows[0].id); tokens.push(token);
  }
});
after(async () => {
  await db.query("DELETE FROM users WHERE id = ANY($1)", [users]);
  await db.query("DELETE FROM shows WHERE id = $1", [show]);
  await db.query("DELETE FROM cinemas WHERE id = -1");
  await db.end();
  process.exit(0);
});

const hold = (token: string, seats: number[]) => fetch(`${url}/bookings`, {
  method: "POST", headers: { "Content-Type": "application/json", Cookie: `sid=${token}` },
  body: JSON.stringify({ showId: show, seats }),
});

test("health", async () => assert.equal((await fetch(`${url}/health`)).status, 200));
test("login ke bina booking nahi", async () => assert.equal((await hold("0".repeat(64), [1])).status, 401));
test("20 log, ek seat: sirf ek ko milti hai", async () => {
  const codes = await Promise.all(tokens.map(async (t) => (await hold(t, [50])).status));
  assert.equal(codes.filter((c) => c === 201).length, 1);
  assert.equal(codes.filter((c) => c === 409).length, 19);
});
test("daam server tay karta hai (Silver + Platinum)", async () => {
  const body = await (await hold(tokens[0], [0, 139])).json();
  assert.equal(body.total, 200 + 300);
});
