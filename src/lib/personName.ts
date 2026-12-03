/**
 * A person's name as printed on the Aadhaar card: letters (English or Telugu), spaces and . ' -
 * Numbers and other signs are not allowed.
 */

// Built with RegExp: the TypeScript target here is older than the "u" (Unicode) regex flag, which every browser supports
const NOT_IN_NAME = new RegExp("[^\\p{L}\\p{M} .'-]", 'gu');
const NAME = new RegExp("^\\p{L}[\\p{L}\\p{M} .'-]*$", 'u');

/** While typing: drop anything that cannot be in a name */
export const cleanPersonName = (s: string) => s.replace(NOT_IN_NAME, '').replace(/\s{2,}/g, ' ').trimStart();

/** For checking before saving */
export const isValidPersonName = (s: string) => NAME.test(s.trim());
