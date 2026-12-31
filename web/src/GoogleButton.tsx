import { useEffect, useRef } from "react";
import { getJson } from "./api";

declare global { interface Window { google?: any } }

let script: Promise<void> | undefined;
const loadGoogle = () => (script ??= new Promise<void>((done, fail) => {
  const s = document.createElement("script");
  s.src = "https://accounts.google.com/gsi/client";
  s.onload = () => done();
  s.onerror = () => { script = undefined; s.remove(); fail(new Error("Google script failed")); };
  document.head.append(s);
}));

// Google ka asli button; password hamare app tak aata hi nahi
export default function GoogleButton({ onUser, onError }: { onUser: (u: { name: string }) => void; onError: (m: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const { googleClientId } = await getJson<{ googleClientId: string | null }>("/api/auth/config");
      if (!googleClientId || !alive) return;
      await loadGoogle();
      if (!alive || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }: { credential: string }) => {
          const res = await fetch("/api/auth/google", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential }),
          });
          const body = await res.json();
          if (res.ok) onUser(body); else onError(body.error);
        },
      });
      window.google.accounts.id.renderButton(box.current, { theme: "filled_black", size: "large", shape: "pill", text: "continue_with", width: 300 });
    })().catch(() => alive && onError("Could not load Google sign-in."));
    return () => { alive = false; };
  }, []);
  return <div ref={box} />;
}
