import { Consumer } from '@/types';

/** One part of the address as typed: single spaces, not too long */
export const cleanAddressPart = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);

/**
 * The home's full address, from Part 1 of the survey (house number, street, colony) and the village.
 * The consent form prints this, so it is not typed a second time.
 */
export const homeAddress = (c?: Partial<Consumer>) =>
  c
    ? [
        c.houseNumber?.trim() && `H.No. ${c.houseNumber.trim()}`,
        c.street?.trim(),
        c.colony?.trim(),
        c.village,
        c.mandal && `${c.mandal} Mandal`,
        c.district && `${c.district} District`,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
