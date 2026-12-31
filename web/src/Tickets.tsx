import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { getJson } from "./api";

type Ticket = { id: number; total: number; ticket: string; starts_at: string; cinema: string; seats: number[]; title: string };
const label = (i: number) => `${"ABCDEFGHIJ"[Math.floor(i / 14)]}${(i % 14) + 1}`;

function Card({ t }: { t: Ticket }) {
  const [qr, setQr] = useState("");
  useEffect(() => { QRCode.toDataURL(t.ticket, { width: 160, margin: 1 }).then(setQr); }, [t.ticket]);
  return (
    <article className="ticket">
      <div>
        <h3>{t.title}</h3>
        <p>{t.cinema}<br />
          {new Date(t.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}<br />
          Seats {t.seats.map(label).join(", ")} · ₹{t.total}<br />
          Booking #{t.id}</p>
        <small>DEMO ticket. Not valid at any cinema.</small>
      </div>
      {qr && <img src={qr} alt={`Booking ${t.id} QR code`} />}
    </article>
  );
}

export default function Tickets() {
  const [list, setList] = useState<Ticket[]>();
  const [error, setError] = useState(false);
  useEffect(() => { getJson<Ticket[]>("/api/tickets").then(setList).catch(() => setError(true)); }, []);
  return (
    <section className="page">
      <a className="back" href="#">← Movies</a>
      <h2>My tickets</h2>
      {error && <p>Could not load tickets. Please log in.</p>}
      {!list && !error && <p>Loading…</p>}
      {list?.length === 0 && <p>No tickets yet. Pick a movie.</p>}
      {list?.map((t) => <Card key={t.id} t={t} />)}
    </section>
  );
}
