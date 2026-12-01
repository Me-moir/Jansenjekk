/**
 * The accretion disk's noise: a tiled lattice of value noise, 64 texels a
 * side, that the disk shader samples as a 3D texture with smooth
 * interpolation. Ported from vgpu's optimized black hole (see ./renderer for
 * the licence), hashing in single precision exactly as its GPU original
 * does, so the disk keeps the reference's look.
 */

export const NOISE_SIZE = 64;

const SEED = 13;
const fr = Math.fround;
const fract = (value: number) => fr(value - Math.floor(value));
const K0 = fr(0.1031);
const K1 = fr(0.103);
const K2 = fr(0.0973);
const K3 = fr(33.33);

function hash31(x: number, y: number, z: number) {
  let qx = fract(fr(x * K0));
  let qy = fract(fr(y * K1));
  let qz = fract(fr(z * K2));
  const d = fr(fr(fr(qx * fr(qy + K3)) + fr(qy * fr(qz + K3))) + fr(qz * fr(qx + K3)));
  qx = fr(qx + d);
  qy = fr(qy + d);
  qz = fr(qz + d);
  return fract(fr(fr(qx + qy) * qz));
}

/** Signed coordinates, so the disk's angular axes match the analytic noise. */
const lattice = (index: number, size: number) => (index < size / 2 ? index : index - size);

let cached: Uint8Array | undefined;

/** The lattice, one byte a texel, x fastest */
export function noiseVolume(): Uint8Array {
  if (cached) return cached;
  const size = NOISE_SIZE;
  const data = new Uint8Array(size * size * size);
  const offset = SEED * 1024;
  let cursor = 0;
  for (let z = 0; z < size; z++) {
    const pz = lattice(z, size) + offset;
    for (let y = 0; y < size; y++) {
      const py = lattice(y, size);
      for (let x = 0; x < size; x++) {
        data[cursor++] = Math.min(255, Math.round(hash31(lattice(x, size), py, pz) * 255));
      }
    }
  }
  cached = data;
  return data;
}
