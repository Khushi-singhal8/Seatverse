import { useMemo } from "react";
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from "three";

const LETTERS = "ABCDEFGHIJ";
type Seat = { label: string; x: number; y: number; z: number };

// saare numbers ek hi texture aur ek hi mesh mein (1 draw call)
export default function SeatNumbers({ seats }: { seats: Seat[] }) {
  const { geometry, texture } = useMemo(() => {
    const COLS = 14, ROWS = 11; // aakhri row mein sirf row ke akshar
    const c = document.createElement("canvas");
    c.width = COLS * 128; c.height = ROWS * 80;
    const g = c.getContext("2d")!;
    g.textAlign = "center"; g.textBaseline = "middle";
    const cell = (i: number, text: string, bg: string, fg: string) => {
      const x = (i % COLS) * 128, y = Math.floor(i / COLS) * 80;
      g.fillStyle = bg; g.beginPath(); g.roundRect(x + 4, y + 4, 120, 72, 16); g.fill();
      g.fillStyle = fg; g.font = "bold 54px Arial"; g.fillText(text, x + 64, y + 43);
    };
    seats.forEach((s, i) => cell(i, s.label, "#fff1d6", "#4a0a12"));
    [...LETTERS].forEach((l, r) => cell(140 + r, l, "#ffc857", "#1d0c08"));

    const pos: number[] = [], uv: number[] = [];
    // w, h size ka plate; back = true to screen ki taraf muh
    const plate = (i: number, x: number, y: number, z: number, w: number, h: number, back = false) => {
      const u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS;
      const v1 = 1 - Math.floor(i / COLS) / ROWS, v0 = v1 - 1 / ROWS;
      const d = back ? -w / 2 : w / 2;
      pos.push(x - d, y - h / 2, z, x + d, y - h / 2, z, x + d, y + h / 2, z, x - d, y - h / 2, z, x + d, y + h / 2, z, x - d, y + h / 2, z);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    };
    seats.forEach((s, i) => {
      plate(i, s.x, s.y + 0.98, s.z + 0.47, 0.64, 0.4);
      plate(i, s.x, s.y + 0.98, s.z + 0.29, 0.64, 0.4, true);
    });
    for (let r = 0; r < 10; r++) {
      const first = seats[r * 14], last = seats[r * 14 + 13];
      for (const x of [first.x - 0.95, last.x + 0.95]) plate(140 + r, x, first.y + 0.6, first.z + 0.3, 0.75, 0.5);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    const texture = new CanvasTexture(c);
    texture.colorSpace = SRGBColorSpace; texture.anisotropy = 16;
    return { geometry, texture };
  }, [seats]);

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial map={texture} transparent alphaTest={0.3} />
    </mesh>
  );
}
