/* VINs, for both sides: the app while one is typed, and the server when it reads one from a photo.
   Plain JavaScript so both can use it. */

const VALUES = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/* I, O and Q are never in a VIN, so they are always a misread 1 or 0. */
export const cleanVin = (text) => String(text || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/I/g, "1").replace(/[OQ]/g, "0");
export const wholeVin = (vin) => /^[A-HJ-NPR-Z0-9]{17}$/.test(vin);

/* The ninth character is worked out from the others, which catches a single wrong one. Cars built for some
   other markets do not follow it, so a mismatch is a reason to look again and not to stop. */
export function vinAddsUp(vin) {
  if (!wholeVin(vin)) return false;
  const left = [...vin].reduce((sum, letter, i) => sum + (VALUES[letter] ?? Number(letter)) * WEIGHTS[i], 0) % 11;
  return vin[8] === (left === 10 ? "X" : String(left));
}
