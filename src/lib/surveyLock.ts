/**
 * Once the installer saves a survey's answers they are fixed: only the consent form can still be
 * filled in, then the survey is sent. Office staff reopening the survey frees them again.
 * No client-only imports here: the server uses this to refuse changes too.
 */
import { SiteSurvey } from '@/types';

/** Saved answers can no longer be changed (only the consent form, then sending) */
export const answersLocked = (s: SiteSurvey | undefined) => !!s?.answersSavedAt;

/** The survey's answer fields. Fixed once saved. */
const ANSWER_FIELDS = [
  'aadhaarNumber',
  'aadhaarPhoto',
  'aadhaarBackPhoto',
  'billPhoto',
  'roofType',
  'roofPhotos',
  'shadeLevel',
  'shadeSources',
  'surroundingsPhotos',
  'decision',
  'decisionNote',
  'answersSavedAt',
  'officeEditedBy',
  'officeEditedAt',
] as const;

/** Keep `locked`'s answers in `next`: once saved they stay as they were */
export const keepSavedAnswers = (locked: SiteSurvey, next: SiteSurvey): SiteSurvey => {
  const out = { ...next } as Record<string, unknown>;
  for (const f of ANSWER_FIELDS) out[f] = (locked as unknown as Record<string, unknown>)[f];
  return out as unknown as SiteSurvey;
};

/** JSON with object keys sorted, so the same data always gives the same text (the database reorders keys) */
export const stableJson = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v as object)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v ?? null);
};

/**
 * The answers, for comparing two copies of a survey. A photo is compared by its id and location,
 * not its link: the link changes when a photo taken offline is uploaded later.
 */
export const answersFingerprint = (s: Record<string, unknown>) => {
  const photo = (p: unknown) => {
    if (!p || typeof p !== 'object') return p ?? null;
    const { url: _url, ...rest } = p as Record<string, unknown>;
    return rest;
  };
  return stableJson(
    ANSWER_FIELDS.map((f) => {
      const v = s[f];
      return Array.isArray(v) && f.endsWith('Photos') ? v.map(photo) : f.endsWith('Photo') ? photo(v) : v ?? null;
    })
  );
};

