/**
 * Aadhaar numbers: any 12 digits. (The office asked for no further check: the check-digit rule
 * refused numbers that field staff typed from real cards.)
 */

/** Only the digits, at most 12 */
export const aadhaarDigits = (s: string) => s.replace(/\D/g, '').slice(0, 12);

/** "234567890124" → "2345 6789 0124" */
export const formatAadhaar = (digits?: string) => (digits ? digits.replace(/(\d{4})(?=\d)/g, '$1 ') : '');

export const isValidAadhaar = (s?: string) => !!s && /^\d{12}$/.test(s);
