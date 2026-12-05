/**
 * WHERE THE APP WORKS. Fixed here on purpose: no screen can change it, only a new release.
 *
 *   Andhra Pradesh: Ananthapuramu district (all mandals and villages)
 *   Andhra Pradesh: Visakhapatnam district, Gajuwaka mandal only (Duvvada and the rest of the mandal)
 *   Telangana:      Nizamabad district (all mandals and villages)
 *   Telangana:      Hyderabad district (its 16 mandals; not Ranga Reddy or Medchal-Malkajgiri)
 *
 * Names are as in the Government of India's Local Government Directory (the lists in src/data/places).
 * Homes, surveys, villages and photos anywhere else are refused, on the phone and on the server.
 */

export interface ServiceArea {
  state: string;
  district: string;
  /** Only this mandal of the district; none: the whole district */
  mandal?: string;
}

export const SERVICE_AREAS: ServiceArea[] = [
  { state: 'Andhra Pradesh', district: 'Ananthapuramu' },
  { state: 'Andhra Pradesh', district: 'Visakhapatnam', mandal: 'Gajuwaka' },
  { state: 'Telangana', district: 'Nizamabad' },
  { state: 'Telangana', district: 'Hyderabad' },
];

/** The states that have an allowed area, in list order */
export const ALLOWED_STATES = Array.from(new Set(SERVICE_AREAS.map((a) => a.state)));

/** Shown whenever something outside the areas is refused */
export const OUTSIDE_AREA =
  'This app works only in Ananthapuramu district and Gajuwaka mandal (Duvvada) of Andhra Pradesh, and Nizamabad and Hyderabad districts of Telangana.';

/**
 * Compare names the way people spell them: letters only, no "district"/"mandal" word, and common
 * spelling differences flattened (Ananthapur / Anantapur, Gajwaka / Gajuvaka, Nizambad ...).
 */
const squash = (s?: string) =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/(district|dist|mandal|mandalam)$/, '')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/sh/g, 's')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/(.)\1+/g, '$1')
    .replace(/u$/, '');

/** Other spellings seen in the lists people upload, by official name */
const ALIASES: Record<string, string[]> = {
  'Andhra Pradesh': ['ap', 'andhra', 'andrapradesh'],
  Telangana: ['ts', 'tg', 'telengana', 'telagana'],
  Ananthapuramu: ['anantapur', 'ananthapur', 'anathapuram', 'anathapur', 'anantpur', 'ananthpur', 'anantapuram'],
  Visakhapatnam: ['vizag', 'visakapatnam', 'vishakapatnam', 'visakhapatnamu', 'vskp'],
  Gajuwaka: ['gajwaka', 'gajuvaka'],
  Nizamabad: ['nizambad', 'nizamabaad', 'nzb'],
  Hyderabad: ['hyderbad', 'hydrabad', 'hyd', 'hyderabadu'],
};

const sameName = (official: string, given?: string) => {
  const g = squash(given);
  if (!g) return false;
  return g === squash(official) || (ALIASES[official] ?? []).some((a) => squash(a) === g);
};

export interface PlaceNames {
  state?: string;
  district?: string;
  mandal?: string;
}

/**
 * The allowed area a place is in, or null. Without a state (older lists), the district decides:
 * no two allowed districts share a name.
 */
export const areaOf = (p: PlaceNames): ServiceArea | null =>
  SERVICE_AREAS.find(
    (a) =>
      (!p.state?.trim() || sameName(a.state, p.state)) &&
      sameName(a.district, p.district) &&
      (!a.mandal || sameName(a.mandal, p.mandal))
  ) ?? null;

export const isAllowedPlace = (p: PlaceNames) => areaOf(p) !== null;

/** Is this state one where the app works at all? */
export const isAllowedState = (state?: string) => ALLOWED_STATES.some((s) => sameName(s, state));

/** District → mandal → village list, cut down to the allowed areas of one state */
export const allowedPart = <V,>(state: string, tree: Record<string, Record<string, V>>): Record<string, Record<string, V>> => {
  const out: Record<string, Record<string, V>> = {};
  for (const a of SERVICE_AREAS) {
    if (a.state !== state) continue;
    const district = Object.keys(tree).find((d) => sameName(a.district, d));
    if (!district) continue;
    const mandals = tree[district];
    out[district] = a.mandal
      ? Object.fromEntries(Object.entries(mandals).filter(([m]) => sameName(a.mandal!, m)))
      : mandals;
  }
  return out;
};
