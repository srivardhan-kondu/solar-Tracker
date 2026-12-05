/**
 * Where is the phone? Finds the Andhra Pradesh or Telangana mandal and district (and the nearest village) for a
 * GPS point, on the phone itself: no maps service, no internet once the data is loaded.
 *
 * Data: mandal outlines and village points from the Government of India's Local Government Directory
 * (LGD, September 2026), with each mandal's district as in the current LGD list. Outlines are
 * simplified (about 30 m), so a photo within BORDER_KM of the home's mandal still counts.
 *
 * Used to print the real location on every photo, and to refuse a photo taken away from the home's
 * mandal and district.
 */

import { isAllowedPlace, SERVICE_AREAS } from './serviceArea';

type Bbox = [number, number, number, number]; // min lat, min lng, max lat, max lng
/** One mandal: name, district index, bounding box, polygons (each a list of rings, each ring flat [lat, lng, lat, lng, ...]) */
type MandalRow = [string, number, Bbox | null, number[][][] | null];
/** One village point: lat, lng, name, mandal index */
type VillageRow = [number, number, string, number];
interface MapData {
  state: string;
  d: string[];
  m: MandalRow[];
  v: VillageRow[];
}

export const AP = 'Andhra Pradesh';
/** The states the app has maps for */
export const MAPPED_STATES = ['Andhra Pradesh', 'Telangana'];

/** A photo this far outside the home's mandal still counts (outlines are approximate) */
const BORDER_KM = 2;
/** Without a mandal outline, the nearest village point must be this close to say where the phone is */
const VILLAGE_FALLBACK_KM = 8;
/** Name a village on the photo only when its point is this close */
const NEAR_VILLAGE_KM = 3;

export interface Located {
  state: string;
  district: string;
  mandal: string;
  /** Nearest village, when one is close */
  village?: string;
}

export interface ExpectedPlace {
  state?: string;
  district?: string;
  mandal?: string;
  village?: string;
}

export type PlaceCheck =
  /** `address`: the real location, printed on the photo */
  | { ok: true; address: string }
  /** `here`: where the phone is (null: outside the mapped states); `home`: where the home is, e.g. "Tenali mandal, Guntur district" */
  | { ok: false; address: string; here: Located | null; home: string };

const norm = (s?: string) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Older or short district names that may be in the consumer list (both states; looked up within the home's state) */
const DISTRICT_ALIASES: Record<string, string> = {
  rangareddy: 'Ranga Reddy',
  rrdistrict: 'Ranga Reddy',
  medchal: 'Medchal Malkajgiri',
  malkajgiri: 'Medchal Malkajgiri',
  jangaon: 'Jangoan',
  jagtial: 'Jagitial',
  bhupalpally: 'Jayashankar Bhupalapally',
  bhupalapally: 'Jayashankar Bhupalapally',
  gadwal: 'Jogulamba Gadwal',
  asifabad: 'Kumuram Bheem Asifabad',
  komarambheem: 'Kumuram Bheem Asifabad',
  kothagudem: 'Bhadradri Kothagudem',
  bhadradri: 'Bhadradri Kothagudem',
  sircilla: 'Rajanna Sircilla',
  bhuvanagiri: 'Yadadri Bhuvanagiri',
  yadadri: 'Yadadri Bhuvanagiri',
  hanamkonda: 'Hanumakonda',
  warangalurban: 'Hanumakonda',
  warangalrural: 'Warangal',
  kadapa: 'Y.S.R. Kadapa',
  cuddapah: 'Y.S.R. Kadapa',
  ysr: 'Y.S.R. Kadapa',
  ysrkadapa: 'Y.S.R. Kadapa',
  nellore: 'Sri Potti Sriramulu Nellore',
  spsnellore: 'Sri Potti Sriramulu Nellore',
  anantapur: 'Ananthapuramu',
  anantapuram: 'Ananthapuramu',
  ananthapur: 'Ananthapuramu',
  konaseema: 'Dr. B.R. Ambedkar Konaseema',
  ambedkarkonaseema: 'Dr. B.R. Ambedkar Konaseema',
  drbrambedkarkonaseema: 'Dr. B.R. Ambedkar Konaseema',
  vizag: 'Visakhapatnam',
  vishakhapatnam: 'Visakhapatnam',
  vishakapatnam: 'Visakhapatnam',
  manyam: 'Parvathipuram Manyam',
  parvathipuram: 'Parvathipuram Manyam',
  alluri: 'Alluri Sitharama Raju',
  asr: 'Alluri Sitharama Raju',
  allurisitaramaraju: 'Alluri Sitharama Raju',
  sathyasai: 'Sri Sathya Sai',
  srisatyasai: 'Sri Sathya Sai',
  puttaparthi: 'Sri Sathya Sai',
  ntr: 'NTR',
  westgodavari: 'West Godavari',
  eastgodavari: 'East Godavari',
};

/** Rough distance in km between two nearby points */
const km = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const dy = (lat2 - lat1) * 110.57;
  const dx = (lng2 - lng1) * 111.32 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.sqrt(dx * dx + dy * dy);
};

const inRing = (lat: number, lng: number, r: number[]) => {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const [yi, xi, yj, xj] = [r[i], r[i + 1], r[j], r[j + 1]];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/** Inside the outer ring and not in a hole */
const inPolygons = (lat: number, lng: number, polys: number[][][]) =>
  polys.some((rings) => inRing(lat, lng, rings[0]) && !rings.slice(1).some((h) => inRing(lat, lng, h)));

/** Distance in km from a point to the edge of the polygons */
const kmToEdge = (lat: number, lng: number, polys: number[][][]) => {
  let best = Infinity;
  const kx = 111.32 * Math.cos(lat * (Math.PI / 180));
  const ky = 110.57;
  for (const rings of polys)
    for (const r of rings)
      for (let i = 0; i + 3 < r.length; i += 2) {
        // Segment in km, relative to the point
        const ax = (r[i + 1] - lng) * kx, ay = (r[i] - lat) * ky;
        const bx = (r[i + 3] - lng) * kx, by = (r[i + 2] - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
        const px = ax + t * dx, py = ay + t * dy;
        best = Math.min(best, Math.sqrt(px * px + py * py));
      }
  return best;
};

/** One state's lookups */
const stateFinder = (data: MapData) => {
  const districtByKey = new Map(data.d.map((d) => [norm(d), d]));
  const findDistrict = (name?: string) => {
    const k = norm(name).replace(/district$/, '');
    if (!k) return undefined;
    const known = districtByKey.get(k) ?? DISTRICT_ALIASES[k];
    return known && data.d.includes(known) ? known : undefined;
  };
  const findMandal = (district: string, name?: string) => {
    const k = norm(name).replace(/mandal$/, '');
    if (!k) return undefined;
    const di = data.d.indexOf(district);
    return data.m.find((m) => m[1] === di && norm(m[0]) === k);
  };

  const nearestVillage = (lat: number, lng: number, mandalIndex?: number) => {
    let best: { row: VillageRow; dist: number } | null = null;
    for (const row of data.v) {
      if (mandalIndex !== undefined && row[3] !== mandalIndex) continue;
      // Cheap filter before the real distance
      if (Math.abs(row[0] - lat) > 0.2 || Math.abs(row[1] - lng) > 0.2) continue;
      const dist = km(lat, lng, row[0], row[1]);
      if (!best || dist < best.dist) best = { row, dist };
    }
    return best;
  };

  /** Inside a mandal outline of this state? */
  const outlineAt = (lat: number, lng: number) =>
    data.m.findIndex(([, , b, polys]) => !!b && !!polys && lat >= b[0] && lat <= b[2] && lng >= b[1] && lng <= b[3] && inPolygons(lat, lng, polys));

  /** The place for a point; `byOutline` false when only a nearby village says so */
  const locate = (lat: number, lng: number, mandalIndex = outlineAt(lat, lng)): Located | null => {
    if (mandalIndex < 0) {
      // No outline here (a few city mandals): go by the nearest village
      const near = nearestVillage(lat, lng);
      if (!near || near.dist > VILLAGE_FALLBACK_KM) return null;
      mandalIndex = near.row[3];
    }
    const [mandal, di] = data.m[mandalIndex];
    const near = nearestVillage(lat, lng, mandalIndex) ?? nearestVillage(lat, lng);
    return { state: data.state, district: data.d[di], mandal, ...(near && near.dist <= NEAR_VILLAGE_KM ? { village: near.row[2] } : {}) };
  };

  /** Outlines of the mandals of a district (or only one of its mandals) */
  const outlinesOf = (district: string, mandal?: string) => {
    const di = data.d.indexOf(district);
    return data.m.filter((m) => m[1] === di && (!mandal || norm(m[0]) === norm(mandal))).flatMap((m) => (m[3] ? [m[3]] : []));
  };

  return { state: data.state, findDistrict, findMandal, outlineAt, locate, outlinesOf };
};

const makeFinder = (maps: MapData[]) => {
  const states = maps.map(stateFinder);

  /** The state, mandal and district for a point, or null when it is in none of the mapped states */
  const locate = (lat: number, lng: number): Located | null => {
    // A mandal outline decides first; only then a nearby village
    for (const st of states) {
      const i = st.outlineAt(lat, lng);
      if (i >= 0) return st.locate(lat, lng, i);
    }
    for (const st of states) {
      const l = st.locate(lat, lng, -1);
      if (l) return l;
    }
    return null;
  };

  // LGD adds short codes to some names, e.g. "Pinapadu (R)", "Tirupati (Nma) (Ct)"
  const clean = (name: string) => name.replace(/\s*\([A-Za-z]{1,3}\)/g, '').trim();
  const describe = (l: Located | null) =>
    l
      ? `${l.village ? `Near ${clean(l.village)}, ` : ''}${l.mandal} Mandal, ${l.district} District, ${l.state}`
      : `Outside ${MAPPED_STATES.join(' and ')}`;

  /**
   * The real location to print, and whether the phone is at the home: inside the home's mandal
   * (or within BORDER_KM of it), or in its district when the mandal cannot be checked.
   * Homes in other states, and names the list does not know, are checked as far as possible.
   */
  const verify = (fix: { latitude: number; longitude: number }, expected?: ExpectedPlace): PlaceCheck => {
    const { latitude: lat, longitude: lng } = fix;
    const here = locate(lat, lng);
    const address = describe(here);
    if (!expected) return { ok: true, address };
    const stateName = expected.state?.trim() || AP;
    const st = states.find((x) => norm(x.state) === norm(stateName));
    // A state without a map cannot be checked
    if (!st) return { ok: true, address };
    const district = st.findDistrict(expected.district);
    const mandal = district ? st.findMandal(district, expected.mandal) : undefined;
    const homeText = [
      mandal ? `${mandal[0]} mandal` : expected.mandal && `${expected.mandal} mandal`,
      (district ?? expected.district) && `${district ?? expected.district} district`,
      st.state,
    ]
      .filter(Boolean)
      .join(', ');
    const wrong = { ok: false as const, address, here, home: homeText };

    const nearHomeMandal = !!mandal?.[3] && (inPolygons(lat, lng, mandal[3]) || kmToEdge(lat, lng, mandal[3]) <= BORDER_KM);
    if (nearHomeMandal) return { ok: true, address };
    if (!here || here.state !== st.state) return wrong;
    if (!district) return { ok: true, address }; // a district name the list does not know: the state is all we can check
    if (here.district !== district) return wrong;
    // Same district: the mandal must match too, when the home's mandal has an outline to check against
    if (mandal?.[3] && here.mandal !== mandal[0]) return wrong;
    return { ok: true, address };
  };

  /**
   * Is this point inside the areas where the app works (serviceArea.ts)? A point within BORDER_KM
   * of an allowed mandal still counts, like the photo check (the outlines are approximate).
   */
  const inServiceArea = (fix: { latitude: number; longitude: number }) => {
    const { latitude: lat, longitude: lng } = fix;
    const here = locate(lat, lng);
    if (here && isAllowedPlace(here)) return true;
    for (const a of SERVICE_AREAS) {
      const st = states.find((x) => x.state === a.state);
      const district = st?.findDistrict(a.district) ?? (st && a.district);
      if (!st || !district) continue;
      for (const polys of st.outlinesOf(district, a.mandal)) {
        if (inPolygons(lat, lng, polys) || kmToEdge(lat, lng, polys) <= BORDER_KM) return true;
      }
    }
    return false;
  };

  return { locate, verify, describe, inServiceArea };
};

export type PlaceFinder = ReturnType<typeof makeFinder>;

let loading: Promise<PlaceFinder> | null = null;

const unwrap = (m: unknown, state: string) => ({ ...(((m as { default?: unknown }).default ?? m) as MapData), state });

/** Load the maps once (about 720 KB for both states); the browser keeps them, so later it works without internet */
export const loadPlaceFinder = () => {
  loading ??= Promise.all([import('@/data/places/andhra-pradesh-map.json'), import('@/data/places/telangana-map.json')])
    .then(([ap, tg]) => makeFinder([unwrap(ap, 'Andhra Pradesh'), unwrap(tg, 'Telangana')]))
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
};
