/**
 * States, districts, mandals and villages for the New survey screen.
 *
 * All states and union territories of India are listed. Andhra Pradesh and Telangana also have their
 * full lists of districts, mandals and villages, from the Government of India's Local Government
 * Directory (LGD, September 2026 data: Andhra Pradesh 28 districts, 688 mandals; Telangana 33
 * districts, 617 mandals). For other states, or a place missing from the list, the installer chooses
 * "Others" and types it.
 */

export const DEFAULT_STATE = 'Andhra Pradesh';

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  // Union territories
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

/** District → mandal → village names */
export type PlaceTree = Record<string, Record<string, string[]>>;

/** States whose districts, mandals and villages the app has */
export const statesWithList = ['Andhra Pradesh', 'Telangana'];

/**
 * The list for one state, or null when the app has none (then everything is typed).
 * Loaded only when needed; the browser keeps it, so it also works later without internet.
 */
export const loadPlaces = async (state: string): Promise<PlaceTree | null> => {
  const m =
    state === 'Andhra Pradesh'
      ? await import('@/data/places/andhra-pradesh.json')
      : state === 'Telangana'
      ? await import('@/data/places/telangana.json')
      : null;
  return m ? ((m.default ?? m) as unknown as PlaceTree) : null;
};
