/*
 * VINadvocate's sample search and the deal math.
 *
 * Everything here is made up. The figures on screen (cost to you, order, how many similar cars cost less) are worked out
 * from this data rather than written into the page, so changing a price or a repair changes every screen.
 */

export const SEARCH = {
  model: "2021 Honda CR-V EX",
  question: "Is this a good deal? 2021 Honda CR-V EX, all-wheel drive, 38,000 miles, $25,400 at a dealer in Dallas",
  near: "Dallas, 75201",
};

export const INSPECTION_PRICE = 199;
export const NEXT_INSPECTION_PRICE = 149; // each further car in the same search

// The five: the shopper's car, and four that each answer a different question.
export const CARS = [
  { id: "yours", yours: true, role: "Your car", place: "Dallas", short: "Your car, Dallas", miles: 38000, ask: 25400 },
  { id: "nearby", role: "Closest match nearby", place: "Fort Worth", short: "Fort Worth", miles: 41000, ask: 25900 },
  { id: "national", role: "Lowest cost nationally", place: "Memphis", short: "Memphis", miles: 44000, ask: 23600, transport: 700 },
  { id: "step-up", role: "A step up", place: "Plano, 2022 model", short: "Plano, 2022 model", miles: 24000, ask: 27300 },
  { id: "online", role: "No-haggle online", place: "Delivered, 7-day return", short: "Online retailer", miles: 36000, ask: 26700, delivered: true },
];

export const KNOWN = [
  "For sale 41 days, with two price cuts totaling $1,100",
  "One open recall, repaired free by a Honda dealer",
  "No salvage or flood record on the title",
];

export const NOT_IN_LISTING = [
  "How much tire and brake life is left",
  "Whether any panel was repaired or repainted",
  "Whether the car has warning codes stored",
];

// What the inspection found on the shopper's car. A finding with a cost is a repair.
export const FINDINGS = [
  { id: "tires", photo: "Tire photo", title: "Four worn tires", label: "Tires", detail: "3/32 inch of tread left", cost: 980 },
  { id: "brakes", photo: "Brake photo", title: "Front and rear brakes", label: "Brakes", detail: "Pads near the wear limit", cost: 870 },
  { id: "scan", photo: "Scan photo", title: "No warning codes", detail: "No leaks, no signs of repaint" },
];

// Asking prices of 64 similar cars, as [price, how many].
export const SIMILAR = [
  [23917, 1], [24083, 1], [24250, 1], [24417, 1], [24583, 1], [24750, 1], [24917, 2], [25083, 2], [25250, 3], [25440, 3],
  [25583, 3], [25750, 3], [25917, 3], [26083, 4], [26250, 4], [26417, 3], [26583, 3], [26750, 3], [26917, 3], [27083, 4],
  [27333, 4], [27583, 2], [27750, 2], [27917, 1], [28083, 1], [28250, 1], [28417, 1], [28583, 1], [28750, 1], [29083, 1],
];
export const PRICE_RANGE = [23500, 29500];

const ORDINALS = ["first", "second", "third", "fourth", "fifth"];

export const money = (n) => `$${n.toLocaleString("en-US")}`;
export const repairTotal = () => FINDINGS.reduce((sum, f) => sum + (f.cost || 0), 0);

/** The five in order of what each would cost the shopper. Repairs count once a car has been inspected. */
export function rankCars(inspected) {
  return CARS
    .map((car) => {
      const repairs = car.yours && inspected ? repairTotal() : 0;
      return { ...car, repairs, inspected: Boolean(car.yours && inspected), cost: car.ask + (car.transport || 0) + repairs };
    })
    .sort((a, b) => a.cost - b.cost);
}

export const place = (cars) => ORDINALS[cars.findIndex((c) => c.yours)];

export function similarCounts(price) {
  let less = 0;
  let total = 0;
  for (const [ask, n] of SIMILAR) {
    total += n;
    if (ask < price) less += n;
  }
  return { less, more: total - less, total };
}
