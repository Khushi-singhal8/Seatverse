import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { getJson } from "./api";
import GoogleButton from "./GoogleButton";

type User = { name: string; email: string; picture: string | null };
type Mode = "login" | "signup" | "verify" | "forgot" | "reset";
const EMPTY = { name: "", email: "", password: "", code: "" };
const TITLES: Record<Mode, [string, string, string]> = {
  login: ["Welcome back", "Log in to book your seats", "Log in"],
  signup: ["Create your account", "It takes less than a minute", "Create account"],
  verify: ["Check your email", "Enter the 6-digit code we sent", "Verify email"],
  forgot: ["Forgot password?", "We will email you a code", "Send code"],
  reset: ["Set a new password", "Enter the code and your new password", "Save password"],
};

function Avatar({ user }: { user: User }) {
  const [broken, setBroken] = useState(false);
  return user.picture && !broken
    ? <img className="avatar" src={user.picture} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    : <span className="avatar">{user.name[0]?.toUpperCase()}</span>;
}

export default function AuthBar() {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<Mode>();
  const [menu, setMenu] = useState(false);
  const [show, setShow] = useState(false);
  const [data, setData] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const loadUser = () => getJson<User | null>("/api/auth/me").then(setUser).catch(() => {});
  useEffect(() => { loadUser(); }, []);

  // bahar click ya Esc se band
  useEffect(() => {
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); setMode(undefined); } };
    addEventListener("pointerdown", out); addEventListener("keydown", esc);
    return () => { removeEventListener("pointerdown", out); removeEventListener("keydown", esc); };
  }, []);

  const go = (next?: Mode) => { setMode(next); setError(""); setShow(false); };
  const done = () => { loadUser(); setData(EMPTY); go(); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
      });
      const body = await res.json();
      if (!res.ok) setError(body.error);
      else if (body.verify) go("verify");
      else if (body.sent) { setData({ ...data, password: "" }); go("reset"); }
      else done();
    } catch { setError("The server did not respond."); }
    setBusy(false);
  }

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (!res.ok) return;
    setUser(null); setMenu(false);
    if (location.hash === "#tickets") location.hash = "";
  }

  const field = (label: string, name: keyof typeof EMPTY, props: InputHTMLAttributes<HTMLInputElement>) => (
    <label>{label}<input {...props} required value={data[name]} onChange={(e) => setData({ ...data, [name]: e.target.value })} /></label>
  );

  return (
    <div className="auth" ref={box}>
      {user ? (
        <>
          <button className="profile" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Account menu"><Avatar user={user} /></button>
          {menu && (
            <nav className="menu">
              <div className="who"><Avatar user={user} /><div><b>{user.name}</b><small>{user.email}</small></div></div>
              <a href="#tickets" onClick={() => setMenu(false)}>🎟️ My tickets</a>
              <a href="#" onClick={() => setMenu(false)}>🎬 Browse movies</a>
              <button onClick={logout}>↪ Log out</button>
            </nav>
          )}
        </>
      ) : <button className="signin" onClick={() => go("login")}>Log in</button>}

      {mode && !user && (
        <div className="overlay" onClick={(e) => e.target === e.currentTarget && go()}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label={TITLES[mode][0]}>
            <button className="close" onClick={() => go()} aria-label="Close">✕</button>
            <img src="/logo.svg" alt="" className="mark" />
            <h2>{TITLES[mode][0]}</h2>
            <p>{TITLES[mode][1]}</p>
            {(mode === "login" || mode === "signup") && (
              <>
                <div className="google"><GoogleButton onUser={done} onError={setError} /></div>
                <div className="or">or use email</div>
              </>
            )}
            <form onSubmit={submit}>
              {mode === "signup" && field("Name", "name", { autoComplete: "name" })}
              {mode !== "verify" && field("Email", "email", { type: "email", autoComplete: "email" })}
              {(mode === "verify" || mode === "reset") && field("6-digit code", "code", { inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6 })}
              {mode !== "verify" && mode !== "forgot" && field(mode === "reset" ? "New password" : "Password", "password",
                { type: show ? "text" : "password", minLength: 8, placeholder: "At least 8 characters", autoComplete: mode === "login" ? "current-password" : "new-password" })}
              {mode !== "verify" && mode !== "forgot" && (
                <div className="row">
                  <button type="button" className="link" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"} password</button>
                  {mode === "login" && <button type="button" className="link" onClick={() => go("forgot")}>Forgot password?</button>}
                </div>
              )}
              {error && <p className="error" role="alert">{error}</p>}
              <button className="primary" disabled={busy}>{busy ? "Please wait…" : TITLES[mode][2]}</button>
            </form>
            <button className="link" onClick={() => go(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "New here? Create an account" : "Back to log in"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
