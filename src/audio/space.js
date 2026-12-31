import { SPEED_OF_SOUND } from './config.js';

// How a sound at `at` reaches the listener { x, y, z, rightX, rightZ }. `near` is where it starts to fade.
export function place(ears, at, near) {
  const dx = at.x - ears.x;
  const dz = at.z - ears.z;
  const distance = Math.hypot(dx, (at.y ?? ears.y) - ears.y, dz);
  return {
    distance,
    pan: (0.85 * (dx * ears.rightX + dz * ears.rightZ)) / Math.max(distance, 3), // centred when very close
    gain: near / Math.max(near, distance),
    cutoff: 700 + 19000 * Math.exp(-distance / 45), // air and plants take the treble first
    delay: distance / SPEED_OF_SOUND,
  };
}

// Pitch change of a source, given how fast the gap to it grows (m/s, negative while it closes).
export const doppler = (opening) => SPEED_OF_SOUND / (SPEED_OF_SOUND + Math.max(-120, Math.min(120, opening)));
