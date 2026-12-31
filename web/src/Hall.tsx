import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BackSide, Color, Group, InstancedMesh, Object3D, Vector3, PerspectiveCamera } from "three";
import { io } from "socket.io-client";
import { youtube, type Details } from "./api";
import SeatNumbers from "./SeatNumbers";

const ROWS = 10, COLS = 14;
// seat number i se jagah: peeche ki row zara oonchi, beech mein aisle
const SEATS = Array.from({ length: ROWS * COLS }, (_, i) => {
  const row = Math.floor(i / COLS), col = i % COLS;
  return {
    label: `${"ABCDEFGHIJ"[row]}${col + 1}`,
    x: col - (COLS - 1) / 2 + (col < COLS / 2 ? -0.8 : 0.8),
    y: row * 0.45, z: row * 1.3,
  };
});

// ek instancedMesh = 140 seats, sirf ek draw call
function Part({ size, offset, picked, taken, onPick, onHover }: {
  onHover: (i?: number) => void;
  size: [number, number, number]; offset: [number, number, number]; picked: number[]; taken: number[]; onPick: (i: number) => void;
}) {
  const ref = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new RoundedBoxGeometry(...size, 3, Math.min(...size) * 0.4), []);
  useLayoutEffect(() => {
    const mesh = ref.current!, o = new Object3D();
    SEATS.forEach((s, i) => {
      o.position.set(s.x + offset[0], s.y + offset[1], s.z + offset[2]);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, new Color(taken.includes(i) ? "#4a4a52" : picked.includes(i) ? "#ffc857" : "#a3203c"));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }, [picked, taken, offset]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, SEATS.length]}
      onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta < 6) onPick(e.instanceId!); }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(e.instanceId); }} onPointerOut={() => onHover(undefined)}>
      <primitive object={geometry} attach="geometry" />
      <meshPhysicalMaterial roughness={0.75} sheen={1} sheenColor="#ff8a7a" />
    </instancedMesh>
  );
}

const PIVOT = 5.85; // seat block ka beech

// camera sirf hall dekhta hai ya chuni hui seat par baithta hai; screen nahi ghoomti
function Rig({ seat, zoom }: { seat?: number; zoom: boolean }) {
  const look = useRef(new Vector3(0, 2, 1));
  useFrame(({ camera, size }, delta) => {
    const k = 1 - Math.exp(-4 * delta);
    const s = seat === undefined ? undefined : SEATS[seat];
    const wide = Math.max(1, 1.3 / (size.width / size.height));
    camera.position.lerp(s ? new Vector3(s.x, s.y + 1.55, s.z - 0.1) : new Vector3(0, zoom ? 12 : 13, zoom ? 15 : 24).multiplyScalar(wide), k);
    look.current.lerp(s ? new Vector3(0, 5, -11) : new Vector3(0, zoom ? 0.5 : 3.2, zoom ? 3 : 1), k);
    camera.lookAt(look.current);
    const cam = camera as PerspectiveCamera;
    cam.fov += ((s ? 72 : 45) - cam.fov) * k;
    cam.updateProjectionMatrix();
  });
  return null;
}

// sirf seats wala hissa ghoomta hai
function Turntable({ angle, children }: { angle: number; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame((_, delta) => { ref.current!.rotation.y += (angle - ref.current!.rotation.y) * (1 - Math.exp(-10 * delta)); });
  return (
    <group ref={ref} position={[0, 0, PIVOT]}>
      <group position={[0, 0, -PIVOT]}>{children}</group>
    </group>
  );
}

// kamra: deewarein andar se dikhti hain, bahar se paar dikhta hai (dollhouse)
function Room({ dim }: { dim: boolean }) {
  return (
    <>
      <mesh position={[0, 5.5, 2]}>
        <boxGeometry args={[24, 14, 29]} />
        <meshStandardMaterial color="#3a1218" roughness={0.95} side={BackSide} />
      </mesh>
      {[-11.8, 11.8].map((x) => [-6, 0, 6, 12].map((z) => (
        <group key={`${x}${z}`} position={[x, 4.5, z]}>
          <mesh><boxGeometry args={[0.15, 1.4, 0.35]} /><meshStandardMaterial emissive="#ffb45a" emissiveIntensity={dim ? 0.5 : 2.5} /></mesh>
          <pointLight position={[x > 0 ? -0.6 : 0.6, 0, 0]} intensity={dim ? 2 : 9} color="#ffb45a" distance={9} />
        </group>
      )))}
      {[-10.2, 10.2].map((x) => [0, 1, 2].map((i) => (
        <mesh key={`${x}${i}`} position={[x + (x > 0 ? -i : i) * 0.55, 6, -10.6 + i * 0.15]}>
          <cylinderGeometry args={[0.45, 0.6, 11, 20]} />
          <meshPhysicalMaterial color="#8c0f1f" roughness={0.7} sheen={1} sheenColor="#ff6a5a" />
        </mesh>
      )))}
      <mesh position={[0, 6, -11.25]}><boxGeometry args={[16.7, 9.7, 0.3]} /><meshStandardMaterial color="#08080a" /></mesh>
      {[-11.5, 11.5].map((x) => (
        <mesh key={x} position={[x, 2, -8]}><boxGeometry args={[0.2, 0.5, 1.4]} /><meshStandardMaterial emissive="#19d36b" emissiveIntensity={2} /></mesh>
      ))}
    </>
  );
}

// seat ke dono taraf haath rakhne ki jagah
function Arms() {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D();
    SEATS.forEach((s, i) => [-0.44, 0.44].forEach((dx, side) => {
      o.position.set(s.x + dx, s.y + 0.48, s.z + 0.05); o.updateMatrix();
      ref.current!.setMatrixAt(i * 2 + side, o.matrix);
    }));
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, SEATS.length * 2]}>
      <boxGeometry args={[0.1, 0.16, 0.66]} />
      <meshStandardMaterial color="#15151a" metalness={0.5} roughness={0.35} />
    </instancedMesh>
  );
}

const SEAT: [number, number, number] = [0, 0.35, 0], BACK: [number, number, number] = [0, 0.85, 0.38];
const extra = (i: number) => (i < 42 ? 0 : i < 98 ? 50 : 100); // Silver, Gold, Platinum
type Props = { movie: Details; cinema: string; time: string; price: number; showId: number; onClose: () => void };

export default function Hall({ movie, cinema, time, price, showId, onClose }: Props) {
  const [picked, setPicked] = useState<number[]>([]);
  const [view, setView] = useState<number>();
  const [note, setNote] = useState("");

  const [taken, setTaken] = useState<number[]>([]);
  const [hold, setHold] = useState<{ id: number; expires_at: string }>();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [now, setNow] = useState(Date.now());
  const left = hold ? Math.max(0, Math.floor((Date.parse(hold.expires_at) - now) / 1000)) : 0;

  const refresh = () => fetch(`/api/shows/${showId}/seats`).then((r) => (r.ok ? r.json() : Promise.reject()))
    .then(setTaken).catch(() => {});

  // har 4 second mein bhari seats dobara poochho
  useEffect(() => {
    refresh();
    const socket = io();
    socket.on("connect", () => { socket.emit("watch", showId); refresh(); });
    socket.on("seats", refresh);
    const poll = setInterval(refresh, 20_000), tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { socket.close(); clearInterval(poll); clearInterval(tick); };
  }, [showId]);

  // jo seat kisi aur ne le li, use apni selection se hatao
  useEffect(() => {
    if (!hold && !done) setPicked((p) => (p.some((i) => taken.includes(i)) ? p.filter((i) => !taken.includes(i)) : p));
  }, [taken, hold, done]);

  useEffect(() => {
    if (hold && !done && left === 0) { setHold(undefined); setPicked([]); setNote("Your seat hold has expired."); refresh(); }
  }, [hold, done, left]);

  async function send(url: string, method: string, body?: object) {
    setBusy(true); setNote("");
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) { setNote(data.error); refresh(); return null; }
      return data;
    } catch { setNote("The server did not respond."); return null; }
    finally { setBusy(false); }
  }
  const holdSeats = async () => { const h = await send("/api/bookings", "POST", { showId, seats: picked }); if (h) { setHold(h); setNow(Date.now()); } };
  const confirm = async () => { if (await send(`/api/bookings/${hold!.id}/confirm`, "POST")) { setDone(true); refresh(); } };
  const cancel = async () => { if (await send(`/api/bookings/${hold!.id}`, "DELETE")) { setHold(undefined); refresh(); } };

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);

  function pick(i: number) {
    if (hold || done || taken.includes(i)) return;
    setNote("");
    if (picked.includes(i)) { setPicked(picked.filter((x) => x !== i)); setView(undefined); }
    else if (picked.length === 6) setNote("You can pick up to 6 seats.");
    else setPicked([...picked, i]);
  }

  const total = picked.reduce((sum, i) => sum + price + extra(i), 0);
  const seated = view !== undefined;
  const [angle, setAngle] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [hover, setHover] = useState<number>();
  const lastX = useRef<number>();
  const drag = (e: ReactPointerEvent) => {
    if (lastX.current === undefined || seated) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    setAngle((a) => a + dx * 0.008);
  };
  return (
    <div className="hall" role="dialog" aria-label="Movie hall">
      <header>
        <button onClick={onClose}>← Back</button>
        <span>{movie.title} · {cinema} · {time}</span>
      </header>
      <div className="stagearea">
      <Canvas style={{ touchAction: "none" }} onPointerDown={(e) => (lastX.current = e.clientX)} onPointerMove={drag}
        onPointerUp={() => (lastX.current = undefined)} onPointerLeave={() => (lastX.current = undefined)} camera={{ position: [0, 16, 28], fov: 45 }}>
        <color attach="background" args={["#080306"]} />
        <ambientLight intensity={seated ? 0.25 : 0.9} />
        <pointLight position={[0, 7, -7]} intensity={seated ? 120 : 200} color="#bcd4ff" />
        <directionalLight position={[5, 12, 10]} intensity={seated ? 0.1 : 0.8} />
        <Room dim={seated} />
        <Turntable angle={seated ? 0 : angle}>
          {SEATS.filter((_, i) => i % COLS === 0).map((x) => (
            <mesh key={x.label} position={[0, x.y - 0.08, x.z - 0.6]}><boxGeometry args={[0.9, 0.03, 0.08]} /><meshStandardMaterial emissive="#ffc857" emissiveIntensity={2.5} /></mesh>
          ))}
        {Array.from({ length: ROWS }, (_, r) => (
          <mesh key={r} position={[0, r * 0.45 - 0.25, r * 1.3]}>
            <boxGeometry args={[17, 0.3, 1.3]} />
            <meshStandardMaterial color="#1c0c12" />
          </mesh>
        ))}
        <Arms />
        <SeatNumbers seats={SEATS} />
        <Part size={[0.75, 0.25, 0.7]} offset={SEAT} picked={picked} taken={taken} onPick={pick} onHover={setHover} />
        <Part size={[0.75, 0.9, 0.16]} offset={BACK} picked={picked} taken={taken} onPick={pick} onHover={setHover} />
        {/* screen: 640x360 px = 16x9 units */}
        </Turntable>
        <Html transform position={[0, 6, -11]} style={{ pointerEvents: "none" }} zIndexRange={[1, 0]}>
          <div className="screen">
            {seated && movie.trailer
              ? <iframe src={youtube(movie.trailer, true)} title="Trailer" allow="autoplay" />
              : <>{movie.poster && <img src={movie.poster} alt="" />}<b>{movie.title}</b></>}
          </div>
        </Html>
        <Rig seat={view} zoom={zoom} />
      </Canvas>
      </div>

      <footer>
        <small>Silver A–C ₹{price} · Gold D–G ₹{price + 50} · Platinum H–J ₹{price + 100}</small>
        {!seated && <>
          <button aria-label="Rotate seats left" onClick={() => setAngle(angle - Math.PI / 4)}>⟲</button>
          <button onClick={() => setAngle(Math.round(angle / (2 * Math.PI)) * 2 * Math.PI)}>Front</button>
          <button aria-label="Rotate seats right" onClick={() => setAngle(angle + Math.PI / 4)}>⟳</button>
          <button onClick={() => setZoom(!zoom)}>{zoom ? "Zoom out" : "Zoom in"}</button>
          <b>{hover === undefined ? "Drag to rotate seats" : `Seat ${SEATS[hover].label}${taken.includes(hover) ? " (taken)" : ""}`}</b>
        </>}
        <p>{note || (picked.length
          ? `Seats: ${picked.map((i) => SEATS[i].label).join(", ")} · Total ₹${total}`
          : "Click a seat to select it. Grey seats are taken.")}</p>
        {picked.length > 0 && !hold && <button disabled={busy} onClick={holdSeats}>Hold seats</button>}
        {hold && !done && <>
          <span>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left</span>
          {paying ? <>
            <span>TEST payment, no real money:</span>
            <button disabled={busy} onClick={confirm}>Success</button>
            <button onClick={() => { setPaying(false); setNote("Test payment failed. Try again before the hold expires."); }}>Fail</button>
          </> : <button onClick={() => { setPaying(true); setNote(""); }}>Pay ₹{total} (test)</button>}
          <button disabled={busy} onClick={cancel}>Cancel</button>
        </>}
        {done && <><b>Booking #{hold!.id} confirmed ✓</b>
          <button onClick={() => { onClose(); location.hash = "tickets"; }}>View QR ticket</button></>}
        {picked.length > 0 && !seated && <button onClick={() => setView(picked[picked.length - 1])}>View from seat</button>}
        {seated && <button onClick={() => setView(undefined)}>Full hall</button>}
      </footer>
    </div>
  );
}
