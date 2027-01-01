import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshReflectorMaterial, Sparkles } from "@react-three/drei";
import { CanvasTexture, CatmullRomCurve3, Color, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh, Object3D, Path, PlaneGeometry, Shape, SRGBColorSpace, Vector3 } from "three";

// kab kya aayega (second)
const AT = { popcorn: 0.3, coke: 1.5, clapper: 2.6, reel: 3.3, tickets: 4.4, glasses: 5.4, name: 6.8 };
const SECONDS = 10;
type V3 = [number, number, number];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
// random jaisa, par har baar same
const rnd = (i: number) => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); };

function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// khila hua popcorn: kai ubhaar wala procedural daana
const kernel = (() => {
  const g = new IcosahedronGeometry(0.2, 2), p = g.attributes.position, v = new Vector3();
  const bumps = Array.from({ length: 7 }, (_, i) => new Vector3(rnd(i) - 0.5, rnd(i + 20) - 0.5, rnd(i + 40) - 0.5).normalize());
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const d = v.clone().normalize();
    v.multiplyScalar(0.7 + bumps.reduce((s, b) => s + Math.max(0, d.dot(b)) ** 6, 0) * 0.55);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
})();

// thande glass par paani ki boondein
function Drops() {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D();
    for (let i = 0; i < 260; i++) {
      const y = rnd(i) * 2.5 - 1.25, a = rnd(i + 50) * 6.28, r = 0.71 + ((y + 1.35) / 2.7) * 0.3;
      o.position.set(Math.cos(a) * r, y, Math.sin(a) * r); o.scale.setScalar(0.5 + rnd(i + 99)); o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 260]}>
      <sphereGeometry args={[0.018, 8, 8]} />
      <meshPhysicalMaterial color="#fff" transparent opacity={0.7} roughness={0} clearcoat={1} />
    </instancedMesh>
  );
}

const stripes = paint(1024, 512, (g) => {
  for (let i = 0; i < 18; i++) { g.fillStyle = i % 2 ? "#fbf6ec" : "#d3101f"; g.fillRect(i * 1024 / 18, 0, 58, 512); }
});
const colaSkin = paint(1024, 512, (g) => {
  g.fillStyle = "#d3101f"; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = "#fff";
  for (const [x, y, r, w] of [[-60, 190, 66, 22], [50, 300, 34, 14], [-10, 390, 22, 11], [95, 430, 15, 9], [430, 250, 50, 18], [620, 380, 26, 12]])
    for (const dx of [0, 1024]) { g.lineWidth = w; g.beginPath(); g.arc(x + dx, y, r, 0, 7); g.stroke(); }
});
const ticketSkin = paint(512, 256, (g) => {
  g.fillStyle = "#e9d3a2"; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#6b4a22"; g.lineWidth = 7; g.strokeRect(20, 20, 472, 216); g.setLineDash([10, 10]);
  g.beginPath(); g.moveTo(390, 20); g.lineTo(390, 236); g.stroke();
  g.fillStyle = "#4a2f14"; g.textAlign = "center"; g.font = "bold 70px Georgia"; g.fillText("CINEMA", 205, 130);
  g.font = "48px Georgia"; g.fillText("★ ★ ★ ★", 205, 195);
});

// upar se girkar uchhalti hui apni jagah par
function Drop({ at, pos, children }: { at: number; pos: V3; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = Math.max(0, clock.elapsedTime - at);
    ref.current!.visible = t > 0;
    // girne ke baad halka sa tairna
    const float = Math.sin(clock.elapsedTime * 1.4 + pos[0]) * 0.07 * clamp(t - 1.2);
    ref.current!.position.set(pos[0], pos[1] + 11 * Math.exp(-4 * t) * Math.abs(Math.cos(5 * t)) + float, pos[2]);
    ref.current!.rotation.y = 1.6 * Math.exp(-3 * t);
  });
  return <group ref={ref}>{children}</group>;
}

// bucket ke upar popcorn ka dher (GPU instancing)
function Popcorn() {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new Object3D(), c = new Color();
    for (let i = 0; i < 430; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 430) * 1.65;
      o.position.set(Math.cos(a) * r, 2.15 + (1 - (r / 1.65) ** 2) * 1.55 + (rnd(i + 3) - 0.5) * 0.3, Math.sin(a) * r);
      o.rotation.set(a, a * 1.7, rnd(i) * 3); o.scale.setScalar(0.9 + rnd(i) * 0.4); o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
      ref.current!.setColorAt(i, c.set(["#fff5d6", "#ffe9ad", "#f4c968", "#fffaec"][i % 4]));
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[kernel, undefined, 430]}>
      <meshPhysicalMaterial roughness={0.6} sheen={1} sheenColor="#fff0c0" emissive="#5a3a08" emissiveIntensity={0.22} />
    </instancedMesh>
  );
}

const White = () => <meshPhysicalMaterial color="#f6f4f0" roughness={0.25} clearcoat={1} />;

function Cola() {
  return (
    <>
      <mesh><cylinderGeometry args={[1.35, 1.0, 3.3, 64, 1, true]} /><meshPhysicalMaterial map={colaSkin} roughness={0.2} clearcoat={1} side={DoubleSide} /></mesh>
      <group scale={[1.3, 1.22, 1.3]}><Drops /></group>
      <mesh position-y={1.73}><cylinderGeometry args={[1.45, 1.45, 0.18, 64]} /><White /></mesh>
      <mesh position-y={1.9}><cylinderGeometry args={[1.2, 1.38, 0.18, 64]} /><White /></mesh>
      <mesh position={[-0.75, 3.05, 0]} rotation-z={0.72}><cylinderGeometry args={[0.1, 0.1, 3, 24]} /><meshPhysicalMaterial color="#e9edf2" metalness={0.5} roughness={0.2} clearcoat={1} /></mesh>
    </>
  );
}

function Clapper() {
  const arm = useRef<Group>(null);
  useFrame(({ clock }) => { arm.current!.rotation.z = 0.16 + 0.35 * (1 - clamp((clock.elapsedTime - AT.clapper - 0.8) * 6)); });
  const bar = (
    <>
      <mesh position={[2.75, 0, 0]}><boxGeometry args={[5.5, 0.6, 0.3]} /><meshPhysicalMaterial color="#0d0d10" roughness={0.3} clearcoat={1} /></mesh>
      {[0.55, 1.5, 2.45, 3.4, 4.35, 5.1].map((x) => <mesh key={x} position={[x, 0, 0.16]} rotation-z={-0.65}><boxGeometry args={[0.36, 0.62, 0.01]} /><meshStandardMaterial color="#f4f1e8" /></mesh>)}
    </>
  );
  return (
    <group position={[-2.75, 0, 0]}>
      <mesh position={[2.75, -2.1, 0]}><boxGeometry args={[5.4, 3, 0.25]} /><meshPhysicalMaterial color="#15161b" roughness={0.35} clearcoat={0.8} /></mesh>
      {[-1.5, -2.35, -3.2].map((y) => <mesh key={y} position={[2.75, y, 0.14]}><boxGeometry args={[5, 0.04, 0.01]} /><meshStandardMaterial color="#b9b9b9" /></mesh>)}
      <group position-y={-0.45}>{bar}</group>
      <group ref={arm} position-y={0.15}>{bar}</group>
    </group>
  );
}

// chandi ki film reel aur neeche film ki patti
function Reel() {
  const spin = useRef<Group>(null);
  const geo = useMemo(() => {
    const sh = new Shape().absarc(0, 0, 1.9, 0, Math.PI * 2, false);
    for (let i = 0; i < 6; i++) sh.holes.push(new Path().absarc(Math.cos(i * 1.047) * 1.15, Math.sin(i * 1.047) * 1.15, 0.48, 0, Math.PI * 2, true));
    return new ExtrudeGeometry(sh, { depth: 0.14, bevelSize: 0.07, bevelThickness: 0.07, curveSegments: 64 });
  }, []);
  useFrame(({ clock }) => { spin.current!.rotation.z = -6 * Math.exp(-(Math.max(0, clock.elapsedTime - AT.reel))) - clock.elapsedTime * 0.25; });
  const silver = <meshStandardMaterial color="#d8d5ce" metalness={1} roughness={0.24} />;
  return (
    <group ref={spin}>
      {[-0.45, 0.25].map((z) => <mesh key={z} geometry={geo} position-z={z}>{silver}</mesh>)}
      <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.55, 0.55, 0.7, 48]} />{silver}</mesh>
      <mesh position-z={0.48}><sphereGeometry args={[0.3, 32, 32]} /><meshPhysicalMaterial color="#c4101f" roughness={0.2} clearcoat={1} /></mesh>
    </group>
  );
}

function FilmStrip() {
  const geo = useMemo(() => {
    const curve = new CatmullRomCurve3([[1.6, 0.15, 1], [2.4, 0.05, 2.4], [3.8, 0.08, 2.8], [5.2, 0.3, 2], [4.6, 0.6, 0.4]].map((p) => new Vector3(...(p as V3))));
    const g = new PlaneGeometry(1, 1, 120, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const at = curve.getPoint((i % 121) / 120); p.setXYZ(i, at.x, at.y + (i < 121 ? 0.55 : 0), at.z); }
    g.computeVertexNormals();
    return g;
  }, []);
  const skin = useMemo(() => paint(1024, 128, (g) => {
    g.fillStyle = "#26364d"; g.fillRect(0, 0, 1024, 128);
    for (let x = 8; x < 1024; x += 32) { g.fillStyle = "#dfe9f5"; g.fillRect(x, 8, 16, 14); g.fillRect(x, 106, 16, 14); }
    for (let x = 8; x < 1024; x += 128) { g.fillStyle = "#7f9cc0"; g.fillRect(x, 32, 112, 64); }
  }), []);
  return <mesh geometry={geo}><meshStandardMaterial map={skin} side={DoubleSide} metalness={0.5} roughness={0.2} transparent opacity={0.9} /></mesh>;
}

function Tickets() {
  return (
    <>
      {[[0, 0, 0, -0.22], [0.25, -0.4, 0.15, -0.38]].map(([x, y, z, r]) => (
        <mesh key={y} position={[x, y, z]} rotation-z={r}>
          <boxGeometry args={[2.9, 1.35, 0.06]} /><meshStandardMaterial map={ticketSkin} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

function Glasses() {
  return (
    <>
      {[["#19b9d8", -0.95], ["#e8313f", 0.95]].map(([c, x]) => (
        <group key={c} position-x={x as number}>
          <mesh><boxGeometry args={[1.6, 0.9, 0.14]} /><meshPhysicalMaterial color="#0c0c0f" roughness={0.25} clearcoat={1} /></mesh>
          <mesh position-z={0.08}><boxGeometry args={[1.25, 0.6, 0.02]} /><meshPhysicalMaterial color={c as string} metalness={0.3} roughness={0.05} clearcoat={1} emissive={c as string} emissiveIntensity={0.3} /></mesh>
        </group>
      ))}
      <mesh position-y={0.25}><boxGeometry args={[0.4, 0.22, 0.14]} /><meshStandardMaterial color="#0c0c0f" /></mesh>
      {[-1.8, 1.8].map((x) => <mesh key={x} position={[x, 0.2, -0.6]} rotation-y={x > 0 ? -0.25 : 0.25}><boxGeometry args={[0.1, 0.18, 1.3]} /><meshStandardMaterial color="#0c0c0f" /></mesh>)}
    </>
  );
}

function Curtain() {
  const geo = useMemo(() => {
    const g = new PlaneGeometry(50, 22, 250, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 2.9) * 0.55 + Math.sin(x * 7.3 + p.getY(i) * 0.25) * 0.12); }
    g.computeVertexNormals();
    return g;
  }, []);
  return <mesh geometry={geo} position={[0, 8, -6]}><meshPhysicalMaterial color="#40040c" roughness={0.8} sheen={1} sheenColor="#ff5a48" side={DoubleSide} /></mesh>;
}

// upar do taraf se peeli spotlight
function Lights() {
  return (
    <>
      <ambientLight intensity={0.55} color="#ffe3c0" />
      <directionalLight position={[3, 8, 12]} intensity={2} color="#fff1dc" />
      {[-6.5, 6.5].map((x) => (
        <group key={x}>
          <spotLight position={[x, 11, -2]} angle={0.55} penumbra={1} intensity={360} color="#ffc873" />
          <pointLight position={[x, 8, -4.5]} intensity={90} color="#ffb85c" />
        </group>
      ))}
      <pointLight position={[0, 1, 6]} intensity={18} color="#8fb4ff" />
    </>
  );
}

// har cheez ki jagah: [laptop, phone]
const PLACE: Record<string, [V3, V3]> = {
  popcorn: [[0.1, 0, 0], [0, 0, 0]], coke: [[-3.15, 1.66, 0.5], [-2.1, 1.66, 2.8]], clapper: [[-0.1, 6.5, -2.2], [0, 9.4, -2.5]],
  reel: [[2.85, 1.98, 1.3], [2.05, 1.98, 3.4]], film: [[0, 0, 0], [-2, 0, 3]], tickets: [[-0.9, 1.55, 2.4], [-0.2, 1.5, 6.5]], glasses: [[-0.7, 0.46, 3.2], [0, 0.5, 9.5]],
};
function Place({ name, at, children }: { name: string; at: number; children: ReactNode }) {
  const phone = useThree((s) => s.size.width < s.size.height);
  return <Drop at={at} pos={PLACE[name][phone ? 1 : 0]}>{children}</Drop>;
}

// naam aate hi sunehra confetti
function Confetti() {
  const ref = useRef<InstancedMesh>(null), o = useMemo(() => new Object3D(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime - AT.name;
    ref.current!.visible = t > 0;
    if (t <= 0) return;
    for (let i = 0; i < 180; i++) {
      o.position.set((rnd(i) - 0.5) * 18 + Math.sin(t * 2 + i) * 0.3, 12 - t * (2 + rnd(i + 1) * 3) + rnd(i + 2) * 5, rnd(i + 4) * 6 - 1);
      o.rotation.set(t * 4 + i, t * 3 + i, i); o.updateMatrix();
      ref.current!.setMatrixAt(i, o.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 180]} visible={false} frustumCulled={false}>
      <planeGeometry args={[0.13, 0.22]} />
      <meshStandardMaterial color="#ffd257" metalness={0.9} roughness={0.25} emissive="#a86a00" emissiveIntensity={0.6} side={DoubleSide} />
    </instancedMesh>
  );
}

function Camera() {
  useFrame(({ camera, clock, size }) => {
    const aspect = size.width / size.height, near = 3 * clamp(clock.elapsedTime / 7);
    if (aspect < 1) {
      // phone: upar se dekho taaki screen upar se neeche tak bhare
      const far = Math.max(1, 0.62 / aspect);
      camera.position.set(0, 17 * far, (43 - near) * far);
      camera.lookAt(0, 1.5, 2);
    } else {
      camera.position.set(0, 4.8, (34 - near) * Math.max(1, 1.5 / aspect));
      camera.lookAt(0, 2.6, 0);
    }
  });
  return null;
}

// pehle saare shaders compile, phir animation 0 se: shuru mein atakta nahi
function Warmup({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  useFrame(({ gl, scene, camera, clock }) => {
    if (++frames.current === 1) gl.compile(scene, camera);
    if (frames.current <= 3) clock.start();
    if (frames.current === 3) onReady();
  });
  return null;
}

export default function Intro({ onDone }: { onDone: () => void }) {
  const [named, setNamed] = useState(false);
  const [ready, setReady] = useState(false);
  const phone = useMemo(() => matchMedia("(max-width: 700px)").matches, []);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onDone();
    if (!ready) return;
    const a = setTimeout(() => setNamed(true), AT.name * 1000), b = setTimeout(onDone, SECONDS * 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [ready]);

  return (
    <div className="intro" role="img" aria-label="SeatVerse">
      <Canvas dpr={phone ? 1 : [1, 1.5]} camera={{ position: [0, 4.8, 33], fov: 19.7 }}>
        <color attach="background" args={["#0d0406"]} />
        <Environment resolution={64} frames={1}>
          <Lightformer position={[0, 1, 10]} scale={[14, 4, 1]} intensity={1.4} color="#fff1d8" />
          <Lightformer position={[0, 8, 2]} scale={[12, 3, 1]} intensity={2.5} color="#ffd9a0" />
          <Lightformer position={[-9, 2, 4]} scale={[3, 8, 1]} intensity={1.8} color="#fff5e4" />
          <Lightformer position={[9, 3, 2]} scale={[2, 8, 1]} intensity={1.2} color="#9bbcff" />
        </Environment>
        <Lights />
        <Curtain />
        <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
          <planeGeometry args={[70, 40]} />
          <MeshReflectorMaterial resolution={phone ? 256 : 512} blur={[200, 60]} mixBlur={1} mixStrength={6} mirror={0.6} color="#0b1224" roughness={0.7} metalness={0.5} />
        </mesh>
        <Place name="popcorn" at={AT.popcorn}>
          <mesh position-y={2.15}><cylinderGeometry args={[1.75, 1.3, 4.3, 64, 1, true]} /><meshPhysicalMaterial map={stripes} roughness={0.35} clearcoat={0.6} side={DoubleSide} /></mesh>
          <mesh position-y={4.3} rotation-x={Math.PI / 2}><torusGeometry args={[1.76, 0.12, 16, 64]} /><White /></mesh>
          <group position-y={2.15}><Popcorn /></group>
        </Place>
        <Place name="coke" at={AT.coke}><Cola /></Place>
        <Place name="clapper" at={AT.clapper}><Clapper /></Place>
        <Place name="reel" at={AT.reel}><Reel /></Place>
        <Place name="film" at={AT.reel + 0.4}><FilmStrip /></Place>
        <Place name="tickets" at={AT.tickets}><Tickets /></Place>
        <Place name="glasses" at={AT.glasses}><Glasses /></Place>
        <Sparkles count={phone ? 30 : 70} scale={[18, 10, 8]} position={[0, 4.5, 2]} size={4} speed={0.35} opacity={0.6} color="#ffdc96" />
        <Confetti />
        <Camera />
        <Warmup onReady={() => setReady(true)} />
      </Canvas>
      {named && <h1 className="name">Seat<em>Verse</em></h1>}
    </div>
  );
}
