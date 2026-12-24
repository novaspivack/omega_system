// What the monitor shows while a picture is on its way: a weak signal that keeps almost locking.
// It never shows a thing that could be taken for part of the scene, only light, noise and tearing.
const W = 176, H = 110, F = 512, GW = 8, GH = 6;
const grain = new Uint8Array(F * 64); for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 256;
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const soft = (t, k = 0) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hash(i + k * 31) * (1 - u) + hash(i + 1 + k * 31) * u; };

export class Signal {
  constructor(canvas, calm = false) { this.canvas = canvas; canvas.className = 'signal'; canvas.width = W; canvas.height = H; this.c = canvas.getContext('2d'); this.img = this.c.createImageData(W, H); this.calm = calm; this.seed = Math.random() * 1000; this.mist = new Float32Array(GW * GH); }
  // t: seconds. strength 0-1: how much has come through. 0 with dead: nothing is coming any more.
  draw(t, strength = 0, dead = false) {
    if (this.calm) t = Math.floor(t / 1.5) * 1.5; const d = this.img.data, s = this.seed, near = dead ? 0 : Math.max(0, soft(t * 0.55, s) * 1.5 - 0.62) * (0.35 + strength * 0.65), lost = 1 - near; // near: how close it is to locking just now
    const roll = (t * (14 + 40 * lost * soft(t * 0.3, s + 3))) % (H * 1.4), bar = (t * 19) % (H * 1.7) - 20, off = Math.floor(hash(Math.floor(t * 24) + s) * grain.length), lift = dead ? 10 : 15 + 14 * strength;
    if (!dead) for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const a = soft(x * 0.62 + t * 0.23 + s, y + 5) * 0.6 + soft(y * 0.8 - t * 0.31, x + s) * 0.4; this.mist[y * GW + x] = Math.max(0, a - 0.4) * 300 * (1 - 0.55 * Math.abs(y / (GH - 1) - 0.45) * 2); }
    const fog = (u, w) => { const a = Math.min(GW - 1.001, Math.max(0, u * (GW - 1))), b = Math.min(GH - 1.001, Math.max(0, w * (GH - 1))), x = Math.floor(a), y = Math.floor(b); let f = a - x, k = b - y; f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k); const m = this.mist, q = y * GW + x; return (m[q] * (1 - f) + m[q + 1] * f) * (1 - k) + (m[q + GW] * (1 - f) + m[q + GW + 1] * f) * k; };
    for (let y = 0; y < H; y++) {
      const v = (y + (near > 0.5 ? 0 : roll)) % H, tear = (soft(y * 0.09 + t * 3.1, s) - 0.5) * 34 * lost * lost + (hash(Math.floor(y / 5) + Math.floor(t * 11) * 7 + s) > 0.93 ? (hash(y + Math.floor(t * 11)) - 0.5) * 70 * lost : 0);
      const edge = Math.max(0, 1 - Math.abs(y - bar) / 9) * 34, sync = near <= 0.5 && Math.abs(v - H + 3) < 3 ? -40 : 0, dim = y % 2 ? 0.8 : 1;
      for (let x = 0; x < W; x++) {
        const u = (x + tear) / W, w = v / H, i = (y * W + x) * 4, n = grain[(off + y * 197 + x * (1 + (y & 1))) % grain.length] / 255;
        const glow = dead ? 0 : fog(u, w) * (0.45 + near * 0.9) * (0.6 + strength * 0.4); // blurred light, never a shape
        const g = (lift + glow + edge * (dead ? 0.3 : 1) + sync + (n - 0.42) * (dead ? 46 : 92 - 58 * near)) * dim, red = (n - 0.5) * 12 * lost;
        d[i] = g * 0.9 + red; d[i + 1] = g + 2; d[i + 2] = g * 0.95 - red + 3; d[i + 3] = 255;
      }
    }
    this.c.putImageData(this.img, 0, 0);
  }
}
