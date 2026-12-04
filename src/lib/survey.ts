import { Consumer, Installation, RoofType, ShadeLevel, SiteSurvey, SurveyConsent, SurveyPhoto } from '@/types';
import { noTranslate, Translate } from '@/i18n/LanguageContext';
import { hasGeo } from '@/lib/geoPhoto';
import { isValidAadhaar } from '@/lib/aadhaar';
import { answersLocked } from '@/lib/surveyLock';
export { answersFingerprint, answersLocked, keepSavedAnswers } from '@/lib/surveyLock';

export const ROOF_TYPES: { value: RoofType; label: string }[] = [
  { value: 'Concrete', label: 'Concrete roof' },
  { value: 'Mud', label: 'Mud roof' },
  { value: 'Sheds', label: 'Sheds' },
  { value: 'Metal sheets', label: 'Metal sheets' },
];

export const SHADE_LEVELS: { value: ShadeLevel; label: string; hint: string }[] = [
  { value: 'None', label: 'No shade', hint: 'Sun falls on the roof all day' },
  { value: 'Some', label: 'Some shade', hint: 'Shade on part of the roof, part of the day' },
  { value: 'Heavy', label: 'A lot of shade', hint: 'Roof is in shade for many hours' },
];

export const SHADE_SOURCES = ['Trees', 'Nearby buildings', 'Water tank', 'Electric poles or wires', 'Hills', 'Other'];

/** How many roof / surroundings photos are allowed */
export const MAX_EXTRA_PHOTOS = 4;

export const surveyFor = (surveys: SiteSurvey[], consumerNumber: string) =>
  surveys.find((s) => s.consumerNumber === consumerNumber);

/**
 * Survey always comes first: a home can be installed only after its survey was sent as "Feasible".
 * No exceptions, so every home the office assigns starts on the installer's Survey screen.
 */
export const canInstall = (surveys: SiteSurvey[], consumerNumber: string) => {
  const s = surveyFor(surveys, consumerNumber);
  return s?.status === 'Submitted' && s.decision === 'Feasible';
};

// Jobs already sent or finished
const CLOSED_STATUSES = ['Completed', 'Received by Server', 'Saved Locally', 'Waiting to Sync'];
// An installation already handed to the office (it is the office's to check now, not the installer's to survey)
const SENT_INSTALLATION = [...CLOSED_STATUSES, 'Needs Review'];

/** Still waiting for a site survey: not surveyed yet, and no installation already sent for it. */
export const needsSurvey = (c: Consumer, surveys: SiteSurvey[], installations: Installation[]) =>
  !CLOSED_STATUSES.includes(c.status) &&
  surveyFor(surveys, c.consumerNumber)?.status !== 'Submitted' &&
  !installations.some((i) => i.consumerNumber === c.consumerNumber && SENT_INSTALLATION.includes(i.status));

/**
 * Office staff can reopen a sent survey only while installation has not started.
 * Returns the reason it cannot be reopened, or null when it can.
 */
export const reopenBlocker = (
  s: SiteSurvey | undefined,
  consumer: Consumer | undefined,
  installations: Installation[],
  t: Translate = noTranslate
): string | null => {
  if (!s || s.status !== 'Submitted') return t('This survey has not been sent yet.');
  if (
    installations.some((i) => i.consumerNumber === s.consumerNumber) ||
    (consumer && !['Assigned', 'Downloaded'].includes(consumer.status))
  )
    return t('Installation has already started at this home, so the survey cannot be reopened.');
  return null;
};

/** The full Aadhaar number, typed in the survey's first part */
export const hasAadhaarNumber = (s: Pick<SiteSurvey, 'aadhaarNumber'> | undefined) => isValidAadhaar(s?.aadhaarNumber);

/** The last 4 digits printed on the consent form (taken from the survey's Aadhaar number) */
export const hasAadhaarLast4 = (s: Pick<SiteSurvey, 'consent'> | undefined) => /^\d{4}$/.test(s?.consent?.aadhaarLast4 ?? '');

/** The first part of the survey: Aadhaar, bill, roof, shade and the decision */
export const surveyFirstPartDone = (s: SiteSurvey) =>
  // All that is left (if anything) is the consent form, which is the second part
  surveyMissing(s).length === (s.decision === 'Feasible' ? consentMissing(s.consent).length : 0);

/**
 * Puts what was filled in on the "New survey" screen into the home's survey.
 * Anything left empty there keeps what the survey already had.
 */
export const mergeSurveyParts = (base: SiteSurvey, parts: SiteSurvey): SiteSurvey => {
  // Answers already saved stay as they were
  if (answersLocked(base)) return base;
  const last4 = parts.consent?.aadhaarLast4;
  const newLast4 = !!last4 && last4 !== base.consent?.aadhaarLast4;
  return {
    ...base,
    aadhaarNumber: parts.aadhaarNumber || base.aadhaarNumber,
    aadhaarPhoto: parts.aadhaarPhoto ?? base.aadhaarPhoto,
    aadhaarBackPhoto: parts.aadhaarBackPhoto ?? base.aadhaarBackPhoto,
    billPhoto: parts.billPhoto ?? base.billPhoto,
    roofType: parts.roofType ?? base.roofType,
    roofPhotos: parts.roofPhotos.length ? parts.roofPhotos : base.roofPhotos,
    shadeLevel: parts.shadeLevel ?? base.shadeLevel,
    shadeSources: parts.shadeLevel ? parts.shadeSources : base.shadeSources,
    surroundingsPhotos: parts.surroundingsPhotos.length ? parts.surroundingsPhotos : base.surroundingsPhotos,
    decision: parts.decision ?? base.decision,
    decisionNote: parts.decisionNote?.trim() ? parts.decisionNote : base.decisionNote,
    answersSavedAt: parts.answersSavedAt ?? base.answersSavedAt,
    // The consent form filled in on the "New survey" screen (it carries its own Aadhaar digits);
    // otherwise a changed Aadhaar number means the consumer must sign the consent form again
    consent: parts.consent
      ? { ...base.consent, ...parts.consent }
      : newLast4
      ? { ...base.consent, aadhaarLast4: last4, signature: undefined, signedAt: undefined }
      : base.consent,
  };
};

/** Every photo of a survey */
export const surveyPhotos = (s: SiteSurvey) =>
  [s.aadhaarPhoto, s.aadhaarBackPhoto, s.billPhoto, ...(s.roofPhotos ?? []), ...(s.surroundingsPhotos ?? [])].filter(Boolean) as SurveyPhoto[];

/** The survey's answers still missing (everything except the consent form). Empty list = all answered. */
export const surveyAnswersMissing = (s: SiteSurvey | undefined, t: Translate = noTranslate): string[] => {
  if (!s) return [t('Survey not started')];
  const out: string[] = [];
  if (!hasAadhaarNumber(s)) out.push(t('Aadhaar number (12 digits)'));
  if (!s.aadhaarPhoto) out.push(t('Aadhaar card photo (front)'));
  if (!s.aadhaarBackPhoto) out.push(t('Aadhaar card photo (back)'));
  if (!s.billPhoto) out.push(t('Electricity bill photo'));
  if (!s.roofType) out.push(t('Type of roof'));
  if (s.roofPhotos.length === 0) out.push(t('At least 1 roof photo'));
  if (!s.shadeLevel) out.push(t('Shade on the roof'));
  if (s.shadeLevel && s.shadeLevel !== 'None' && s.shadeSources.length === 0) out.push(t('What is causing the shade'));
  if (s.surroundingsPhotos.length === 0) out.push(t('At least 1 photo of the surroundings'));
  if (!s.decision) out.push(t('Your decision: Feasible or Not feasible'));
  if (s.decision === 'Not Feasible' && !s.decisionNote?.trim()) out.push(t('Reason why it is not feasible'));
  const noGeo = surveyPhotos(s).filter((p) => p && !hasGeo(p)).length;
  if (noGeo) out.push(t('{n} photo(s) have no location — remove and take again', { n: noGeo }));
  return out;
};

/** Everything still needed before the survey can be sent. Empty list = ready. */
export const surveyMissing = (s: SiteSurvey | undefined, t: Translate = noTranslate): string[] => {
  if (!s) return [t('Survey not started')];
  const out = surveyAnswersMissing(s, t);
  if (s.decision === 'Feasible') out.push(...consentMissing(s.consent, t));
  return out;
};

/** What is still needed on the consent form. Empty list = signed and complete. */
export const consentMissing = (c: SurveyConsent | undefined, t: Translate = noTranslate): string[] => {
  const out: string[] = [];
  if (!c?.address?.trim()) out.push(t('Consent form: address'));
  if (!c?.roofAreaSqFt || c.roofAreaSqFt <= 0) out.push(t('Consent form: roof area given'));
  if (!c?.caste) out.push(t('Consent form: SC or ST'));
  if (!c?.signature) out.push(t("Consent form: consumer's signature"));
  return out;
};
