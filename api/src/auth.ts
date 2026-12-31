import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { OAuth2Client } from "google-auth-library";
import { Router, json, type Request, type Response } from "express";
import { db } from "./db.js";
import { sendMail } from "./mail.js";

const hashIt = promisify(scrypt) as (p: string, salt: string, len: number) => Promise<Buffer>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const WEEK = 7 * 86_400_000;

let ready: Promise<unknown> | undefined;
export const setup = () => (ready ??= db.query(`
  CREATE TABLE IF NOT EXISTS users (id serial PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL,
    password text NOT NULL, role text NOT NULL DEFAULT 'user', created_at timestamptz DEFAULT now());
  CREATE TABLE IF NOT EXISTS sessions (token text PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS picture text;
  CREATE TABLE IF NOT EXISTS codes (email text PRIMARY KEY, code text NOT NULL, attempts integer NOT NULL DEFAULT 0,
    expires_at timestamptz NOT NULL, sent_at timestamptz NOT NULL DEFAULT now());
`).catch((e) => { ready = undefined; throw e; }));

const tokenFrom = (req: Request) => req.headers.cookie?.match(/(?:^|;\s*)sid=([a-f0-9]{64})/)?.[1];
const cookie = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;

// booking mein bhi yahi function batayega ki kaun logged in hai
export async function currentUser(req: Request) {
  const token = tokenFrom(req);
  if (!token) return null;
  await setup();
  const { rows } = await db.query(
    `SELECT u.id, u.name, u.email, u.role, u.picture FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > now() AND u.verified`, [sha(token)]);
  return rows[0] ?? null;
}

async function startSession(res: Response, userId: number) {
  const token = randomBytes(32).toString("hex");
  // database mein token ka hash, asli token sirf user ke cookie mein
  await db.query("INSERT INTO sessions VALUES ($1, $2, $3)", [sha(token), userId, new Date(Date.now() + WEEK)]);
  res.cookie("sid", token, { ...cookie, maxAge: WEEK });
}

// 15 minute mein ek IP se 10 se zyada koshish nahi
const tries = new Map<string, { n: number; until: number }>();
function tooMany(ip: string) {
  const t = tries.get(ip);
  if (!t || t.until < Date.now()) { tries.set(ip, { n: 1, until: Date.now() + 900_000 }); return false; }
  return ++t.n > 20;
}

export const auth = Router();
auth.use(json({ limit: "5kb" }));

// 6 digit code email par; ek minute mein ek hi baar
async function sendCode(email: string) {
  const code = String(randomInt(100000, 1000000));
  const { rowCount } = await db.query(
    `INSERT INTO codes (email, code, expires_at) VALUES ($1, $2, now() + interval '10 minutes')
     ON CONFLICT (email) DO UPDATE SET code = $2, attempts = 0, sent_at = now(), expires_at = now() + interval '10 minutes'
     WHERE codes.sent_at < now() - interval '1 minute'`, [email, sha(code)]);
  if (rowCount) await sendMail(email, "Your SeatVerse code", `Your code is ${code}. It expires in 10 minutes.`);
}

// 5 galat koshish ke baad code bekaar
async function useCode(email: string, code: string) {
  const { rows } = await db.query(
    "UPDATE codes SET attempts = attempts + 1 WHERE email = $1 AND attempts < 5 AND expires_at > now() RETURNING code", [email]);
  if (rows[0]?.code !== sha(code)) return false;
  return (await db.query("DELETE FROM codes WHERE email = $1 AND code = $2", [email, sha(code)])).rowCount === 1;
}

const makeHash = async (password: string) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await hashIt(password, salt, 64)).toString("hex")}`;
};
async function matches(password: string, stored = "00:00") {
  const [salt, hash] = stored.split(":");
  const given = await hashIt(password, salt, 64);
  return hash.length === 128 && timingSafeEqual(given, Buffer.from(hash, "hex"));
}

auth.post("/:action(signup|login|verify|forgot|reset)", async (req, res) => {
  try {
    if (tooMany(req.ip ?? "")) return void res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
    const action = req.params.action;
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const code = String(req.body?.code ?? "").trim();
    const name = String(req.body?.name ?? "").trim().slice(0, 60);
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 120 || (action === "signup" && !name) ||
        (action !== "forgot" && (password.length < 8 || password.length > 100)))
      return void res.status(400).json({ error: "Enter a valid email and a password of at least 8 characters." });
    await setup();
    const user = (await db.query("SELECT id, name, password, verified FROM users WHERE email = $1", [email])).rows[0];

    if (action === "signup") {
      // jawab hamesha same, taaki koi pata na kar sake ki email registered hai
      if (user?.verified) await sendMail(email, "SeatVerse account", "You already have an account. Please log in or reset your password.");
      else {
        await db.query(
          `INSERT INTO users (name, email, password) VALUES ($1,$2,$3)
           ON CONFLICT (email) DO UPDATE SET name = $1, password = $3 WHERE NOT users.verified`,
          [name, email, await makeHash(password)]);
        await sendCode(email);
      }
      return void res.json({ verify: true });
    }
    if (action === "forgot") {
      if (user) await sendCode(email);
      return void res.json({ sent: true });
    }
    if (action === "reset") {
      if (!user || !(await useCode(email, code))) return void res.status(400).json({ error: "Wrong or expired code." });
      await db.query("UPDATE users SET password = $1, verified = true WHERE id = $2", [await makeHash(password), user.id]);
      await db.query("DELETE FROM sessions WHERE user_id = $1", [user.id]); // purane login band
    } else {
      if (!(await matches(password, user?.password))) return void res.status(401).json({ error: "Wrong email or password." });
      if (action === "verify") {
        if (!(await useCode(email, code))) return void res.status(400).json({ error: "Wrong or expired code." });
        await db.query("UPDATE users SET verified = true WHERE id = $1", [user.id]);
      } else if (!user.verified) {
        await sendCode(email);
        return void res.json({ verify: true });
      }
    }
    await startSession(res, user.id);
    res.json({ name: user.name });
  } catch (error) {
    console.error((error as Error).message);
    res.status(500).json({ error: "Something went wrong on the server." });
  }
});

auth.get("/config", (_req, res) => { res.json({ googleClientId: process.env.GOOGLE_CLIENT_ID ?? null }); });

const google = new OAuth2Client();
auth.post("/google", async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return void res.status(503).json({ error: "Google sign-in is not configured." });
  if (tooMany(req.ip ?? "")) return void res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
  let info;
  try {
    // Google ke signature, expiry aur audience ki jaanch server par
    info = (await google.verifyIdToken({ idToken: String(req.body?.credential ?? ""), audience: clientId })).getPayload();
  } catch { info = undefined; }
  if (!info?.email || !info.email_verified) return void res.status(401).json({ error: "Google sign-in failed." });
  try {
    await setup();
    // bina verify wale purane account ka password hata do, taaki koi aur use na kar sake
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password, verified) VALUES ($1, $2, 'google:', true)
       ON CONFLICT (email) DO UPDATE SET verified = true,
         password = CASE WHEN users.verified THEN users.password ELSE 'google:' END
       RETURNING id, name`,
      [(info.name ?? "Movie fan").slice(0, 60), info.email.toLowerCase()]);
    await db.query("UPDATE users SET picture = $1 WHERE id = $2", [info.picture ?? null, rows[0].id]);
    await startSession(res, rows[0].id);
    res.json({ name: rows[0].name });
  } catch (error) {
    console.error((error as Error).message);
    res.status(500).json({ error: "Something went wrong on the server." });
  }
});

auth.get("/me", async (req, res) => {
  try { res.json(await currentUser(req)); } catch { res.status(500).json(null); }
});

auth.post("/logout", async (req, res) => {
  try {
    const token = tokenFrom(req);
    if (token) await db.query("DELETE FROM sessions WHERE token = $1", [sha(token)]);
    res.clearCookie("sid", cookie).json({});
  } catch { res.status(500).json({ error: "Could not log out." }); }
});
