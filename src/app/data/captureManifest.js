/*
 * Slot structure for the first-section demo. No photo files.
 * A captured slot draws a neutral frame in the UI. The 12 doors-closed
 * angles keep the outline art in outlines12.json.
 */

export const CAPTURE_SLOTS = {
  "id-vin": { label: "VIN plate" },
  "id-jamb": { label: "Door sticker" },
  "id-odo": { label: "Odometer" },

  "c-0": { label: "Front-left 3/4", angle: "30" },
  "c-1": { label: "Front", angle: "0" },
  "c-2": { label: "Front-right 3/4", angle: "-30" },
  "c-3": { label: "Right-front", angle: "-60" },
  "c-4": { label: "Right side", angle: "-90" },
  "c-5": { label: "Right-rear", angle: "-120" },
  "c-6": { label: "Rear-right 3/4", angle: "-150" },
  "c-7": { label: "Rear", angle: "180" },
  "c-8": { label: "Rear-left 3/4", angle: "150" },
  "c-9": { label: "Left-rear", angle: "120" },
  "c-10": { label: "Left side", angle: "90" },
  "c-11": { label: "Left-front", angle: "60" },

  "w-fl": { label: "Front left" },
  "w-fr": { label: "Front right" },
  "w-rl": { label: "Rear left" },
  "w-rr": { label: "Rear right" },
};

export function slotLabel(id) {
  return CAPTURE_SLOTS[id]?.label || "";
}
