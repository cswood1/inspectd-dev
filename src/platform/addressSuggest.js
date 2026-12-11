/*
 * Street-address suggestions for the New inspection form. Photon is asked first; a short local
 * list answers immediately and covers a slow or throttled response. Manual typing is never blocked.
 */

const STATES = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT",
  Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL",
  Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA",
  Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV",
  "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND",
  Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
  Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV",
  Wisconsin: "WI", Wyoming: "WY",
};

export const FALLBACK_ADDRESSES = [
  {address: "1200 Congress Ave", city: "Austin", state: "TX", zip: "78701"},
  {address: "4500 N Lamar Blvd", city: "Austin", state: "TX", zip: "78756"},
  {address: "201 E Main St", city: "Round Rock", state: "TX", zip: "78664"},
  {address: "3200 W Airport Fwy", city: "Irving", state: "TX", zip: "75038"},
  {address: "2525 McKinnon St", city: "Dallas", state: "TX", zip: "75201"},
  {address: "6100 W Plano Pkwy", city: "Plano", state: "TX", zip: "75024"},
  {address: "4800 Main St", city: "Frisco", state: "TX", zip: "75034"},
  {address: "1701 Wynkoop St", city: "Denver", state: "CO", zip: "80202"},
  {address: "1420 S Teller St", city: "Lakewood", state: "CO", zip: "80226"},
  {address: "1600 Wewatta St", city: "Denver", state: "CO", zip: "80202"},
  {address: "180 Peachtree St NW", city: "Atlanta", state: "GA", zip: "30303"},
  {address: "250 E Ponce de Leon Ave", city: "Decatur", state: "GA", zip: "30030"},
  {address: "11720 Amber Park Dr", city: "Alpharetta", state: "GA", zip: "30009"},
  {address: "1 Music Sq W", city: "Nashville", state: "TN", zip: "37203"},
  {address: "330 Franklin Rd", city: "Brentwood", state: "TN", zip: "37027"},
  {address: "1950 Old Fort Pkwy", city: "Murfreesboro", state: "TN", zip: "37129"},
  {address: "2100 Shattuck Ave", city: "Berkeley", state: "CA", zip: "94709"},
  {address: "1 E Fordham Rd", city: "Bronx", state: "NY", zip: "10467"},
  {address: "2280 S 1300 E", city: "Salt Lake City", state: "UT", zip: "84106"},
  {address: "10450 S State St", city: "Sandy", state: "UT", zip: "84070"},
  {address: "3500 S Redwood Rd", city: "West Valley City", state: "UT", zip: "84119"},
  {address: "715 US Hwy 72 E", city: "Athens", state: "AL", zip: "35611"},
];

function stateAbbr(raw){
  const s = String(raw || "").trim();
  if (/^[A-Za-z]{2}$/.test(s)) return s.toUpperCase();
  return STATES[s] || "";
}

/** Local matches for a street query of at least 3 characters. */
export function matchAddresses(query, limit = 5){
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 3) return [];
  const words = q.split(/\s+/).filter(Boolean);
  return FALLBACK_ADDRESSES.filter(a => {
    const hay = `${a.address} ${a.city} ${a.state} ${a.zip}`.toLowerCase();
    return words.every(w => hay.includes(w));
  }).slice(0, limit);
}

function fromPhoton(feature){
  const p = feature?.properties || {};
  const country = String(p.countrycode || p.country || "");
  if (country && country !== "US" && country !== "United States") return null;
  const street = [p.housenumber, p.street].filter(Boolean).join(" ").trim();
  const address = street || (/^\d/.test(p.name || "") ? p.name : "");
  const city = p.city || p.town || p.village || p.locality || "";
  const state = stateAbbr(p.state);
  const zip = String(p.postcode || "").match(/\d{5}/)?.[0] || "";
  if (!address || !city || !state) return null;
  return {address, city, state, zip};
}

/** Photon suggestions. Resolves to [] on timeout, abort, or a non-US miss. */
export async function remoteAddresses(query, signal){
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 900);
  const stop = () => ctrl.abort();
  signal?.addEventListener("abort", stop);
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lang=en&bbox=-179,18,-66,72`;
    const res = await fetch(url, {signal: ctrl.signal});
    if (!res.ok) return [];
    const data = await res.json();
    const out = [];
    for (const feature of data.features || []) {
      const row = fromPhoton(feature);
      if (row && !out.some(x => x.address === row.address && x.zip === row.zip)) out.push(row);
    }
    return out.slice(0, 5);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}
