'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Send,
  Trash2,
  X,
  XCircle,
  Lock,
  Pencil,
  Save,
} from 'lucide-react';
import { noTranslate, useLang } from '@/i18n/LanguageContext';
import { useApp } from '@/context/AppContext';
import { isOfficeRole } from '@/lib/access';
import { Consumer, SiteSurvey, SurveyPhoto } from '@/types';
import { DEFAULT_STATE, PlaceTree, loadPlaces, statesWithList } from '@/lib/places';
import { ALLOWED_STATES, OUTSIDE_AREA, allowedPart, isAllowedPlace } from '@/lib/serviceArea';
import { aadhaarDigits, formatAadhaar, isValidAadhaar } from '@/lib/aadhaar';
import {
  MAX_EXTRA_PHOTOS,
  ROOF_TYPES,
  SHADE_LEVELS,
  SHADE_SOURCES,
  consentMissing,
  hasAadhaarNumber,
  needsSurvey,
  surveyFirstPartDone,
  surveyFor,
  surveyMissing,
  surveyAnswersMissing,
  answersLocked,
} from '@/lib/survey';
import { cleanPersonName, isValidPersonName } from '@/lib/personName';
import { DEFAULT_CAPACITY_KW } from '@/lib/company';
import { LocationCheck } from '@/components/camera/LocationCheck';
import { CameraCapture } from '@/components/camera/CameraCapture';
import { PhotoVerification } from '@/components/camera/PhotoVerification';
import { formatGeo, hasGeo, mapsLink } from '@/lib/geoPhoto';
import { ExpectedPlace, loadPlaceFinder } from '@/lib/placeFinder';
import { villagesOf } from '@/lib/workArea';
import { ConsentSection } from './ConsentForm';
import { DecisionBadge, LabelledPhoto, ReopenedNotice, ReopenSurveyControl, SurveySummary } from './SurveySummary';
import { useBackClose } from '@/lib/backNav';

const btnPrimary =
  'px-6 py-3 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-colors disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed';
const btnBack =
  'px-5 py-3 border border-slate-300 rounded-xl text-base font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2';

const now = () => new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/* ---------- Photo taking ---------- */

/** One big button that opens the in-app camera. Photos cannot be uploaded from the phone. */
const PhotoPicker: React.FC<{ onPicked: (photo: SurveyPhoto) => void; title: string; stampLabel: string; homePlace?: ExpectedPlace }> = ({
  onPicked,
  title,
  stampLabel,
  homePlace,
}) => {
  const { t } = useLang();
  const { surveyVillageCheck } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnPrimary + ' w-full sm:w-auto'}>
        <Camera className="w-5 h-5" />
        {t('Take photo')}
      </button>
      {open && (
        <CameraCapture
          title={title}
          stampLabel={stampLabel}
          homePlace={homePlace}
          villageCheck={surveyVillageCheck}
          onClose={() => setOpen(false)}
          onCapture={(shot) => {
            setOpen(false);
            onPicked({ id: `svp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, ...shot });
          }}
        />
      )}
    </>
  );
};

/** A taken photo, with a button to remove it */
const PhotoTile: React.FC<{ photo: SurveyPhoto; label: string; onRemove: () => void; onOpen: () => void }> = ({
  photo,
  label,
  onRemove,
  onOpen,
}) => {
  const { t } = useLang();
  return (
    <div className={`rounded-xl border-2 overflow-hidden bg-white ${hasGeo(photo) ? 'border-emerald-300' : 'border-red-300'}`}>
      <button type="button" onClick={onOpen} className="block w-full" aria-label={t('View {label}', { label })}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.url} alt={label} className="w-full h-40 object-cover bg-slate-100" />
      </button>
      <div className="p-2.5 flex items-center justify-between gap-2">
        <span className="min-w-0">
          <span className={`text-sm font-bold flex items-center gap-1 ${hasGeo(photo) ? 'text-emerald-700' : 'text-red-700'}`}>
            {hasGeo(photo) ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 flex-shrink-0" />}
            {label}
          </span>
          <span className={`block text-xs ${hasGeo(photo) ? 'text-slate-500' : 'text-red-700 font-semibold'}`}>
            {photo.geo ? formatGeo(photo.geo) : hasGeo(photo) ? '' : t('No location — remove and take again')}
          </span>
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 flex items-center gap-1"
        >
          <Trash2 className="w-4 h-4" />
          {t('Remove')}
        </button>
      </div>
    </div>
  );
};

/* ---------- Layout pieces ---------- */

const Section: React.FC<{ num: number; title: string; done: boolean; hint?: string; children: React.ReactNode }> = ({
  num,
  title,
  done,
  hint,
  children,
}) => {
  const { t } = useLang();
  return (
    <section className={`bg-white rounded-2xl border-2 p-4 sm:p-6 space-y-4 ${done ? 'border-emerald-200' : 'border-slate-200'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`w-9 h-9 flex-shrink-0 rounded-full flex items-center justify-center text-base font-bold ${
              done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {done ? '✓' : num}
          </span>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {hint && <p className="text-sm text-slate-600 mt-0.5">{hint}</p>}
          </div>
        </div>
        <span className={`text-sm font-bold whitespace-nowrap ${done ? 'text-emerald-700' : 'text-slate-400'}`}>
          {done ? t('✓ Done') : t('To do')}
        </span>
      </div>
      {children}
    </section>
  );
};

/** Big radio-style choice buttons */
const ChoiceGrid = <V extends string>({
  options,
  value,
  onChange,
  disabled,
  cols = 'grid-cols-2 lg:grid-cols-4',
}: {
  options: { value: V; label: string; hint?: string }[];
  value?: V;
  onChange: (v: V) => void;
  disabled?: boolean;
  cols?: string;
}) => {
  const { t } = useLang();
  return (
    <div className={`grid gap-2 ${cols}`} role="radiogroup">
      {options.map((o) => {
        const selected = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`text-left px-4 py-3.5 rounded-xl border-2 transition-colors disabled:cursor-not-allowed ${
              selected ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
            }`}
          >
            <div className="text-base font-bold">{t(o.label)}</div>
            {o.hint && <div className={`text-sm mt-0.5 ${selected ? 'text-white/90' : 'text-slate-500'}`}>{t(o.hint)}</div>}
          </button>
        );
      })}
    </div>
  );
};

/* ---------- The survey questions: Aadhaar, bill, roof, shade, decision ---------- */

const fieldCls = 'w-full px-4 py-3 bg-white border-2 rounded-xl text-base';

/** One numbered question */
const SubPart: React.FC<{
  num?: number;
  title: string;
  done: boolean;
  /** Show a red star: must be filled in */
  required?: boolean;
  optional?: boolean;
  hint?: string;
  children: React.ReactNode;
}> = ({ num, title, done, required, optional, hint, children }) => {
  const { t } = useLang();
  return (
    <div className="space-y-3 pt-5 border-t border-slate-200 first:pt-0 first:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {num !== undefined && (
            <span
              className={`w-7 h-7 flex-shrink-0 rounded-full flex items-center justify-center text-sm font-bold ${
                done ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {num}
            </span>
          )}
          <div>
            <h4 className="text-base font-bold text-slate-900">
              {title}
              {required && <Req />}
            </h4>
            {hint && <p className="text-sm text-slate-600 mt-0.5">{hint}</p>}
          </div>
        </div>
        <span className={`text-sm font-bold whitespace-nowrap ${done ? 'text-emerald-700' : 'text-slate-400'}`}>
          {done ? t('✓ Done') : optional ? t('Optional') : t('To do')}
        </span>
      </div>
      {children}
    </div>
  );
};

/** Which survey questions are answered */
const answered = (s: SiteSurvey) => ({
  aadhaarNumber: hasAadhaarNumber(s),
  aadhaarPhotos: !!s.aadhaarPhoto && !!s.aadhaarBackPhoto,
  bill: !!s.billPhoto,
  roof: !!s.roofType && s.roofPhotos.length > 0,
  shade: !!s.shadeLevel && (s.shadeLevel === 'None' || s.shadeSources.length > 0) && s.surroundingsPhotos.length > 0,
  decision: !!s.decision && (s.decision === 'Feasible' || !!s.decisionNote?.trim()),
});

/**
 * The survey questions as pieces, so the New survey screen can put them in its own order
 * between the home's details. The survey page shows them one after another.
 */
const useSurveyQuestions = ({
  s,
  update,
  stampNumber,
  homePlace,
  onOpenPhoto,
  photosLockedReason,
}: {
  s: SiteSurvey;
  update: (change: (s: SiteSurvey) => SiteSurvey) => void;
  /** Consumer number printed on each photo */
  stampNumber: string;
  /** Where the home is: photos can be taken only there. The address printed on them comes from the GPS. */
  homePlace?: ExpectedPlace;
  onOpenPhoto: (p: LabelledPhoto) => void;
  /** When set, photos cannot be taken yet and this says why */
  photosLockedReason?: string;
}) => {
  const { t } = useLang();

  const locked = photosLockedReason && (
    <div className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 max-w-md flex items-start gap-2">
      <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
      {photosLockedReason}
    </div>
  );

  const extraPhotos = (key: 'roofPhotos' | 'surroundingsPhotos', label: string) => {
    const list = s[key];
    return (
      <div className="space-y-3">
        {list.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {list.map((p, i) => (
              <PhotoTile
                key={p.id}
                photo={p}
                label={t(label, { n: i + 1 })}
                onOpen={() => onOpenPhoto({ photo: p, label, n: i + 1 })}
                onRemove={() => update((d) => ({ ...d, [key]: d[key].filter((x) => x.id !== p.id) }))}
              />
            ))}
          </div>
        )}
        {list.length < MAX_EXTRA_PHOTOS ? (
          <div className="max-w-md space-y-1">
            <div className="text-sm font-semibold text-slate-700">
              {list.length === 0
                ? t('Add at least 1 photo (up to {max}).', { max: MAX_EXTRA_PHOTOS })
                : t('{n} of {max} photos. Add more if it helps.', { n: list.length, max: MAX_EXTRA_PHOTOS })}
            </div>
            {locked || (
              <PhotoPicker
                title={t(label, { n: list.length + 1 })}
                stampLabel={`${stampNumber} · ${noTranslate(label, { n: list.length + 1 })}`}
                homePlace={homePlace}
                onPicked={(photo) => update((d) => ({ ...d, [key]: [...d[key], photo].slice(0, MAX_EXTRA_PHOTOS) }))}
              />
            )}
          </div>
        ) : (
          <div className="text-sm text-slate-600">{t('{max} photos added. Remove one to add another.', { max: MAX_EXTRA_PHOTOS })}</div>
        )}
      </div>
    );
  };

  const singlePhoto = (key: 'billPhoto' | 'aadhaarPhoto' | 'aadhaarBackPhoto', label: string) => {
    const p = s[key];
    return p ? (
      <div className="max-w-sm">
        <PhotoTile photo={p} label={t(label)} onOpen={() => onOpenPhoto({ photo: p, label })} onRemove={() => update((d) => ({ ...d, [key]: undefined }))} />
      </div>
    ) : (
      locked || (
        <div className="max-w-md">
          <PhotoPicker
            title={t(label)}
            stampLabel={`${stampNumber} · ${label}`}
            homePlace={homePlace}
            onPicked={(photo) => update((d) => ({ ...d, [key]: photo }))}
          />
        </div>
      )
    );
  };

  const aadhaar = s.aadhaarNumber || '';
  const setAadhaar = (raw: string) =>
    update((d) => {
      const digits = aadhaarDigits(raw);
      // The last 4 digits are printed on the consent form, so a new number means the consumer signs again
      const last4 = isValidAadhaar(digits) ? digits.slice(8) : undefined;
      const consent =
        last4 === d.consent?.aadhaarLast4 ? d.consent : { ...d.consent, aadhaarLast4: last4, signature: undefined, signedAt: undefined };
      return { ...d, aadhaarNumber: digits || undefined, consent };
    });
  const aadhaarWrong = aadhaar.length === 12 && !isValidAadhaar(aadhaar);

  const aadhaarNumberInput = (
    <label className="block space-y-1.5">
      <span className="text-base font-bold text-slate-800">
        {t('Aadhaar number (12 digits)')}
        <Req />
      </span>
      <input
        type="text"
        inputMode="numeric"
        maxLength={14}
        autoComplete="off"
        value={formatAadhaar(aadhaar)}
        onChange={(e) => setAadhaar(e.target.value)}
        placeholder="1234 5678 9012"
        className={`${fieldCls} font-mono tracking-wider ${aadhaarWrong ? 'border-red-400' : 'border-slate-300'}`}
      />
      {aadhaarWrong ? (
        <span className="block text-sm font-semibold text-red-700">{t('This Aadhaar number is not right. Check each digit with the card.')}</span>
      ) : aadhaar.length > 0 && aadhaar.length < 12 ? (
        <span className="block text-sm text-slate-500">{t('{n} of 12 digits', { n: aadhaar.length })}</span>
      ) : null}
    </label>
  );

  const aadhaarPhotos = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="space-y-2">
        <div className="text-sm font-bold text-slate-700">
          {t('Front')}
          <Req />
        </div>
        {singlePhoto('aadhaarPhoto', 'Aadhaar card (front)')}
      </div>
      <div className="space-y-2">
        <div className="text-sm font-bold text-slate-700">
          {t('Back')}
          <Req />
        </div>
        {singlePhoto('aadhaarBackPhoto', 'Aadhaar card (back)')}
      </div>
    </div>
  );

  const bill = singlePhoto('billPhoto', 'Electricity bill');

  const roof = (
    <>
      <ChoiceGrid options={ROOF_TYPES} value={s.roofType} onChange={(v) => update((d) => ({ ...d, roofType: v }))} />
      {(s.roofType === 'Mud' || s.roofType === 'Sheds') && (
        <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          {t('Check carefully that this roof is strong enough to hold the panels and stand.')}
        </div>
      )}
      {extraPhotos('roofPhotos', 'Roof photo {n}')}
    </>
  );

  const shade = (
    <>
      <ChoiceGrid
        options={SHADE_LEVELS}
        value={s.shadeLevel}
        cols="grid-cols-1 sm:grid-cols-3"
        onChange={(v) => update((d) => ({ ...d, shadeLevel: v, shadeSources: v === 'None' ? [] : d.shadeSources }))}
      />
      {s.shadeLevel && s.shadeLevel !== 'None' && (
        <fieldset className="space-y-2">
          <legend className="text-base font-bold text-slate-800 mb-2">{t('What is causing the shade? (tick all that apply)')}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {SHADE_SOURCES.map((src) => {
              const on = s.shadeSources.includes(src);
              return (
                <label
                  key={src}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border-2 cursor-pointer text-base font-semibold ${
                    on ? 'bg-brand-50 border-brand-500 text-brand-900' : 'bg-white border-slate-300 text-slate-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      update((d) => ({
                        ...d,
                        shadeSources: on ? d.shadeSources.filter((x) => x !== src) : [...d.shadeSources, src],
                      }))
                    }
                    className="w-5 h-5 accent-brand-600"
                  />
                  {t(src)}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      <p className="text-sm text-slate-600">{t('Take photos from the roof showing trees, buildings or anything else nearby.')}</p>
      {extraPhotos('surroundingsPhotos', 'Surroundings photo {n}')}
    </>
  );

  const decision = (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup">
        {(
          [
            ['Feasible', 'Feasible', 'Installation can go ahead', CheckCircle2, 'bg-emerald-600 border-emerald-600'],
            ['Not Feasible', 'Not feasible', 'Do not install at this home', XCircle, 'bg-red-600 border-red-600'],
          ] as const
        ).map(([value, label, hint, Icon, onClass]) => {
          const selected = s.decision === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => update((d) => ({ ...d, decision: value }))}
              className={`text-left px-5 py-4 rounded-xl border-2 flex items-center gap-3 ${
                selected ? `${onClass} text-white` : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-8 h-8 flex-shrink-0" />
              <span>
                <span className="block text-lg font-bold">{t(label)}</span>
                <span className={`block text-sm ${selected ? 'text-white/90' : 'text-slate-500'}`}>{t(hint)}</span>
              </span>
            </button>
          );
        })}
      </div>
      {s.decision === 'Feasible' && s.shadeLevel === 'Heavy' && (
        <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          {t('You said the roof gets a lot of shade. Are you sure it is feasible? Explain in the notes below.')}
        </div>
      )}
      {s.decision && (
        <label className="block space-y-1.5">
          <span className="text-base font-bold text-slate-800">
            {s.decision === 'Not Feasible' ? t('Why is it not feasible? (needed)') : t('Notes for the office (optional)')}
          </span>
          <textarea
            value={s.decisionNote || ''}
            onChange={(e) => update((d) => ({ ...d, decisionNote: e.target.value }))}
            rows={3}
            placeholder={s.decision === 'Not Feasible' ? t('e.g. Mud roof is too weak, big tree shades the roof all day') : ''}
            className="w-full px-4 py-3 bg-white border-2 border-slate-300 rounded-xl text-base"
          />
        </label>
      )}
    </>
  );

  return { aadhaarNumberInput, aadhaarPhotos, bill, roof, shade, decision, done: answered(s) };
};

/** The survey page: every question, one after another */
const SurveyFields: React.FC<Parameters<typeof useSurveyQuestions>[0]> = (props) => {
  const { t } = useLang();
  const q = useSurveyQuestions(props);
  return (
    <div className="space-y-5">
      <SubPart
        required
        title={t('Aadhaar card')}
        done={q.done.aadhaarNumber && q.done.aadhaarPhotos}
        hint={t('Type the Aadhaar number, then take photos of the front and the back of the card.')}
      >
        <div className="max-w-sm">{q.aadhaarNumberInput}</div>
        {q.aadhaarPhotos}
      </SubPart>
      <SubPart required title={t('Electricity bill')} done={q.done.bill} hint={t('A clear photo of the latest bill. The consumer number must be readable.')}>
        {q.bill}
      </SubPart>
      <SubPart required title={t('Roof')} done={q.done.roof} hint={t('What is the roof made of? Then take photos of the whole roof.')}>
        {q.roof}
      </SubPart>
      <SubPart required title={t('Shade and surroundings')} done={q.done.shade} hint={t('Look around the roof. Will anything block the sunlight?')}>
        {q.shade}
      </SubPart>
      <SubPart required title={t('Your decision')} done={q.done.decision} hint={t('Can solar panels be installed at this home?')}>
        {q.decision}
      </SubPart>
    </div>
  );
};

/* ---------- Where the home is: State, District, Mandal, Village ---------- */

const OTHERS = '__others__';

/**
 * The installer's choice. `other` is the level from which they type instead of choosing
 * ("Others", for a place missing from the list). States without a list are typed in full.
 */
interface PlaceChoice {
  state: string;
  district: string;
  mandal: string;
  village: string;
  other: '' | 'district' | 'mandal' | 'village';
}
const noPlace: PlaceChoice = { state: DEFAULT_STATE, district: '', mandal: '', village: '', other: '' };

const placeComplete = (p: PlaceChoice) => !!(p.state.trim() && p.district.trim() && p.mandal.trim() && p.village.trim());
const placeText = (p: PlaceChoice) => ({ state: p.state.trim(), district: p.district.trim(), mandal: p.mandal.trim(), village: p.village.trim() });

/** The district → mandal → village list for a state, loaded when the state is chosen */
const usePlaceTree = (state: string) => {
  const [tree, setTree] = useState<PlaceTree | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'none' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setTree(null);
    if (!statesWithList.includes(state)) {
      setStatus('none');
      return;
    }
    setStatus('loading');
    loadPlaces(state)
      .then((t) => {
        if (cancelled) return;
        // Only the districts and mandals where the app works (serviceArea.ts)
        setTree(t ? allowedPart(state, t) : t);
        setStatus(t ? 'ready' : 'none');
      })
      .catch(() => !cancelled && setStatus('failed'));
    return () => {
      cancelled = true;
    };
  }, [state, attempt]);
  return { tree, status, retry: () => setAttempt((n) => n + 1) };
};

/** Red star after a label: this must be filled in */
const Req: React.FC = () => (
  <span className="text-red-600 font-bold" aria-hidden="true">
    {' '}*
  </span>
);

const PlacePicker: React.FC<{ value: PlaceChoice; onChange: (p: PlaceChoice) => void; errorField?: string }> = ({ value: p, onChange, errorField }) => {
  const { t } = useLang();
  const { tree, status, retry } = usePlaceTree(p.state);
  const border = (f: string) => (errorField === f ? 'border-red-400' : 'border-slate-300');
  const listed = status === 'ready' && tree ? tree : null;
  // From which level the names are typed
  const from = listed ? p.other : 'district';
  const typed = (level: 'district' | 'mandal' | 'village') =>
    from === 'district' || (from === 'mandal' && level !== 'district') || (from === 'village' && level === 'village');
  const others = <option value={OTHERS}>{t('Others (type it)')}</option>;
  const text = (level: 'district' | 'mandal' | 'village', placeholder: string) => (
    <input
      value={p[level]}
      onChange={(e) => onChange({ ...p, [level]: e.target.value })}
      autoComplete="off"
      placeholder={t(placeholder)}
      className={`${fieldCls} ${border(level)}`}
    />
  );
  const label = (s: string) => (
    <span className="text-base font-bold text-slate-800">
      {t(s)}
      <Req />
    </span>
  );
  const mandals = listed && p.district && p.other !== 'district' ? Object.keys(listed[p.district] ?? {}) : [];
  const villageNames = listed && p.district && p.mandal && !p.other ? listed[p.district]?.[p.mandal] ?? [] : [];
  const villageNamesWhileTyping = listed && p.other === 'village' ? listed[p.district]?.[p.mandal] ?? [] : [];

  return (
    <div className="space-y-3">
      {status === 'loading' && <div className="text-sm text-slate-600">{t('Loading the list of districts, mandals and villages…')}</div>}
      {status === 'failed' && (
        <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {t('Could not load the list of villages. Check the internet and try again, or type the names below.')}
          <button type="button" onClick={retry} className="underline font-semibold">
            {t('Try again')}
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="block space-y-1.5">
          {label('State')}
          <select value={p.state} onChange={(e) => onChange({ ...noPlace, state: e.target.value })} className={`${fieldCls} border-slate-300`}>
            {ALLOWED_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5">
          {label('District')}
          {listed && (
            <select
              value={p.other === 'district' ? OTHERS : p.district}
              onChange={(e) =>
                onChange(e.target.value === OTHERS ? { ...noPlace, state: p.state, other: 'district' } : { ...noPlace, state: p.state, district: e.target.value })
              }
              className={`${fieldCls} ${border('district')}`}
            >
              <option value="">{t('Choose district')}</option>
              {Object.keys(listed).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
          {typed('district') && text('district', 'Type the district')}
        </label>

        <label className="block space-y-1.5">
          {label('Mandal')}
          {listed && from !== 'district' && (
            <select
              value={p.other === 'mandal' ? OTHERS : p.mandal}
              disabled={!p.district}
              onChange={(e) =>
                onChange(
                  e.target.value === OTHERS
                    ? { ...noPlace, state: p.state, district: p.district, other: 'mandal' }
                    : { ...noPlace, state: p.state, district: p.district, mandal: e.target.value }
                )
              }
              className={`${fieldCls} ${border('mandal')} disabled:bg-slate-100`}
            >
              <option value="">{p.district ? t('Choose mandal') : t('Choose the district first')}</option>
              {mandals.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
          {typed('mandal') && text('mandal', 'Type the mandal')}
        </label>

        <label className="block space-y-1.5">
          {label('Village')}
          {listed && from !== 'district' && from !== 'mandal' && (
            <select
              value={p.other === 'village' ? OTHERS : p.village}
              disabled={!p.mandal}
              onChange={(e) =>
                onChange(e.target.value === OTHERS ? { ...p, village: '', other: 'village' } : { ...p, village: e.target.value, other: '' })
              }
              className={`${fieldCls} ${border('village')} disabled:bg-slate-100`}
            >
              <option value="">{p.mandal ? t('Choose village') : t('Choose the mandal first')}</option>
              {(p.other === 'village' ? villageNamesWhileTyping : villageNames).map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
              {others}
            </select>
          )}
          {typed('village') && text('village', 'Type the village')}
        </label>
      </div>
    </div>
  );
};

/* ---------- New survey: the installer starts one on their own ---------- */

const emptyParts = (userId: string, userName: string): SiteSurvey => ({
  id: '',
  consumerNumber: '',
  surveyorId: userId,
  surveyorName: userName,
  status: 'Draft',
  startedAt: '',
  roofPhotos: [],
  shadeSources: [],
  surroundingsPhotos: [],
});

/** A New survey that is not saved yet stays on the phone, so a refresh or no internet loses nothing */
const pendingKey = (userId: string) => `SOLAR_TRACKER_NEW_SURVEY_V3_${userId}`;
interface PendingNewSurvey {
  number: string;
  name: string;
  mobile: string;
  alternateMobile: string;
  place: PlaceChoice;
  /** Missing on drafts kept before the address was asked */
  address?: HomeAddressInput;
  parts: SiteSurvey;
}

type HomeAddressInput = { houseNumber: string; street: string; colony: string };
const noAddress: HomeAddressInput = { houseNumber: '', street: '', colony: '' };

/** House number (needed), street and colony (optional): printed on the consent form, so it is typed only here */
const AddressFields: React.FC<{ value: HomeAddressInput; onChange: (v: HomeAddressInput) => void; onBlur?: () => void; houseError?: boolean }> = ({
  value,
  onChange,
  onBlur,
  houseError,
}) => {
  const { t } = useLang();
  const box = (key: keyof HomeAddressInput, label: string, required: boolean, placeholder: string) => (
    <label className="block space-y-1.5">
      <span className="text-base font-bold text-slate-800">
        {label}
        {required ? <Req /> : <span className="font-normal text-slate-500"> ({t('optional')})</span>}
      </span>
      <input
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
        onBlur={onBlur}
        autoComplete="off"
        placeholder={placeholder}
        className={`${fieldCls} ${key === 'houseNumber' && houseError ? 'border-red-400' : 'border-slate-300'}`}
      />
    </label>
  );
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {box('houseNumber', t('House number'), true, t('e.g. 4-56/1'))}
      {box('street', t('Street'), false, t('e.g. Temple Street'))}
      {box('colony', t('Colony'), false, t('e.g. Gandhi Nagar'))}
    </div>
  );
};

/**
 * A big "New survey" button. It opens one screen with the home's details and the whole survey,
 * in the order the installer collects them. The office does not need to assign the home first.
 */
const NewSurvey: React.FC<{
  /** openIt: go to the home's survey (completed); otherwise stay on the list (draft) */
  onStarted: (consumerNumber: string, message: string, openIt: boolean) => void;
  onOpenPhoto: (p: LabelledPhoto) => void;
}> = ({
  onStarted,
  onOpenPhoto,
}) => {
  const { t } = useLang();
  const { startOwnSurvey, villages, currentUser, surveyVillageCheck } = useApp();
  // With the village check on, photos must be taken inside the installer's villages, so they need some first
  const noVillages = surveyVillageCheck && !villagesOf(currentUser, villages).length;
  const [formOpen, setFormOpen] = useState(false);
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [place, setPlace] = useState<PlaceChoice>(noPlace);
  const [address, setAddress] = useState<HomeAddressInput>(noAddress);
  const [parts, setParts] = useState<SiteSurvey>(() => emptyParts(currentUser.id, currentUser.name));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string; list?: string[] } | null>(null);
  const [notKept, setNotKept] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Back hides the form; what was filled in stays on the phone
  useBackClose(formOpen, () => setFormOpen(false));

  // Bring back a New survey that was not saved yet
  useEffect(() => {
    try {
      const raw = localStorage.getItem(pendingKey(currentUser.id));
      if (raw) {
        const p = JSON.parse(raw) as PendingNewSurvey;
        setNumber(p.number);
        setName(cleanPersonName(p.name ?? ''));
        setMobile(p.mobile);
        setAlternateMobile(p.alternateMobile);
        setPlace(p.place);
        setAddress(p.address ?? noAddress);
        setParts(p.parts);
        setFormOpen(true);
      }
    } catch {
      /* nothing kept */
    }
    setLoaded(true);
  }, [currentUser.id]);

  // Keep it on the phone as the installer fills it in
  useEffect(() => {
    if (!loaded || !formOpen) return;
    const p: PendingNewSurvey = { number, name, mobile, alternateMobile, place, address, parts };
    try {
      localStorage.setItem(pendingKey(currentUser.id), JSON.stringify(p));
      setNotKept(false);
    } catch {
      setNotKept(true);
    }
  }, [loaded, formOpen, number, name, mobile, alternateMobile, place, address, parts, currentUser.id]);

  const placeDone = placeComplete(place);
  const stampNumber = number.trim().toUpperCase();

  const q = useSurveyQuestions({
    s: parts,
    update: (change) => setParts((p) => change(p)),
    stampNumber,
    homePlace: placeDone ? placeText(place) : undefined,
    onOpenPhoto,
    // Every photo carries the consumer number, the address, and the latitude and longitude
    photosLockedReason: !placeDone
      ? t('Choose the state, district, mandal and village (1) first. The address is printed on every photo.')
      : !stampNumber
      ? t('Type the consumer number (2) first. It is printed on every photo.')
      : undefined,
  });

  const close = () => {
    try {
      localStorage.removeItem(pendingKey(currentUser.id));
    } catch {
      /* ignore */
    }
    setFormOpen(false);
    setNumber('');
    setName('');
    setMobile('');
    setAlternateMobile('');
    setPlace(noPlace);
    setAddress(noAddress);
    setParts(emptyParts(currentUser.id, currentUser.name));
    setError(null);
  };

  const hasWork =
    !!(number || name || mobile || alternateMobile || place.district || address.houseNumber || parts.aadhaarNumber || parts.aadhaarPhoto || parts.aadhaarBackPhoto) ||
    !!(parts.billPhoto || parts.roofType || parts.shadeLevel || parts.decision) ||
    parts.roofPhotos.length > 0 ||
    parts.surroundingsPhotos.length > 0;

  const cancel = () => {
    if (hasWork && !window.confirm(t('Throw away this new survey? The details and photos you added will be removed.'))) return;
    close();
  };

  /** draft: save what is filled in, to finish later. completed: everything marked * is needed, then the answers are fixed. */
  const submit = async (mode: 'draft' | 'completed') => {
    if (busy) return;
    const missing = !place.district.trim()
      ? 'district'
      : !place.mandal.trim()
      ? 'mandal'
      : !place.village.trim()
      ? 'village'
      : !address.houseNumber.trim()
      ? 'houseNumber'
      : !number.trim()
      ? 'consumerNumber'
      : !name.trim()
      ? 'name'
      : !mobile.trim()
      ? 'mobile'
      : null;
    // Everything marked * must be filled in before the survey can be saved
    const list: string[] = [];
    if (!placeDone) list.push(t('Where is the home? (state, district, mandal, village)'));
    if (!address.houseNumber.trim()) list.push(t('House number'));
    if (!number.trim()) list.push(t('Consumer number'));
    if (!name.trim()) list.push(t('Name on the Aadhaar card'));
    else if (!isValidPersonName(name)) list.push(t('The name on the Aadhaar card can have only letters. Remove any numbers or signs.'));
    // In the order of the form: the mobile number comes after the bill. A draft needs only the home's details.
    const answers = mode === 'completed' ? [...surveyAnswersMissing(parts, t), ...(parts.decision === 'Feasible' ? consentMissing(parts.consent, t) : [])] : [];
    const afterBill = answers.filter((m) => [t('Aadhaar number (12 digits)'), t('Aadhaar card photo (front)'), t('Aadhaar card photo (back)'), t('Electricity bill photo')].includes(m));
    list.push(...afterBill);
    if (!mobile.trim()) list.push(t('Mobile number'));
    list.push(...answers.filter((m) => !afterBill.includes(m)));
    const field = missing ?? (name.trim() && !isValidPersonName(name) ? 'name' : undefined);
    // Only where the app works (the server checks this too)
    if (placeDone && !isAllowedPlace(placeText(place))) {
      setError({ message: t(OUTSIDE_AREA), field: 'district' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (list.length) {
      setError({
        message:
          mode === 'completed'
            ? t('Some fields marked * are empty. Fill them in, or tap "Save as draft" to finish later:')
            : t('To save a draft, fill in at least the home details:'),
        field,
        list,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setError(null);
    if (
      mode === 'completed' &&
      !window.confirm(
        parts.decision === 'Feasible'
          ? t('Complete this survey as FEASIBLE? It is sent, and the home moves on to installation. The answers cannot be changed after this.')
          : t('Complete this survey as NOT FEASIBLE? It is sent, this home will not be installed and the office will be told. The answers cannot be changed after this.')
      )
    )
      return;
    setBusy(true);
    setError(null);
    const res = await startOwnSurvey(
      number,
      {
        name,
        mobile,
        alternateMobile,
        ...address,
        ...placeText(place),
        // The application (ULA) number is no longer asked in the survey; the office adds it later if needed
        ula: '',
      },
      // A completed survey's answers are fixed from now on; a draft can still be edited
      mode === 'completed' ? { ...parts, answersSavedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) } : parts,
      // Complete: sent at once, no second step
      mode === 'completed'
    );
    setBusy(false);
    if (!res.ok) {
      setError({ message: res.message, field: res.field });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    close();
    onStarted(
      res.consumer.consumerNumber,
      res.alreadySent
        ? t("This home's survey was already sent, so nothing new was saved.")
        : res.alreadyYours
        ? t('This home was already on your list. What you filled in is saved.')
        : mode === 'draft'
        ? t('Saved as draft. Tap "Edit draft" on the home to finish it.')
        : res.sent?.message ?? t('Saved. Check the survey below, then send it.'),
      mode === 'completed'
    );
  };

  if (!formOpen) {
    return (
      <button onClick={() => setFormOpen(true)} className={btnPrimary + ' w-full sm:w-auto text-lg py-4'}>
        <Plus className="w-6 h-6" />
        {t('New survey')}
      </button>
    );
  }

  if (noVillages) {
    return (
      <div className="bg-white rounded-2xl border-2 border-amber-300 p-5 space-y-3" role="alert">
        <div className="text-base font-bold text-slate-900 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          {t('No villages yet')}
        </div>
        <p className="text-base text-slate-600">{t('The office has not given you any villages yet. Ask them to add your villages first.')}</p>
        <button onClick={close} className={btnBack}>
          {t('Close')}
        </button>
      </div>
    );
  }

  const border = (f: string) => (error?.field === f ? 'border-red-400' : 'border-slate-300');

  return (
    <form
      // Only the "Complete survey" button completes it: not Enter in a box, and not a button of the
      // camera or any other part shown inside this form
      onSubmit={(e) => e.preventDefault()}
      className="bg-white rounded-2xl border-2 border-brand-200 p-4 sm:p-5 space-y-5"
    >
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-5 h-5 text-brand-600" />
          {t('New survey')}
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">{t('Fill in everything from top to bottom. Your work is kept on this phone until you save.')}</p>
        <p className="text-sm text-slate-600 mt-0.5">
          <span className="text-red-600 font-bold">*</span> {t('must be filled in')}
        </p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-base font-semibold text-red-900 flex items-start gap-2" role="alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>
            {error.message}
            {error.list && (
              <ul className="list-disc pl-5 mt-1 space-y-0.5 font-normal">
                {error.list.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            )}
            {!error.field && !error.list && !notKept && <span className="block text-sm font-normal mt-0.5">{t('What you filled in stays on this phone. Try again in a moment.')}</span>}
          </span>
        </div>
      )}
      {notKept && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm font-semibold text-amber-900 flex items-start gap-2" role="alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          {t('Phone storage is full, so this new survey is not kept if you close the page. Save it before you leave this screen.')}
        </div>
      )}

      <div className="space-y-5">
        <SubPart
          num={1}
          required
          title={t('Where is the home?')}
          done={placeDone && !!address.houseNumber.trim()}
          hint={t('Choose the village and type the house number. This address is printed on every photo and on the consent form.')}
        >
          <PlacePicker value={place} onChange={setPlace} errorField={error?.field} />
          <AddressFields value={address} onChange={setAddress} houseError={error?.field === 'houseNumber'} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="block space-y-1.5">
              <span className="text-base font-bold text-slate-800">{t('Solar size')}</span>
              <div className="px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl text-base font-semibold text-slate-700">{DEFAULT_CAPACITY_KW} kW</div>
              <span className="block text-sm text-slate-500">{t('The same for every home. No need to type it.')}</span>
            </div>
          </div>
        </SubPart>

        <SubPart num={2} required title={t('Consumer number')} done={!!number.trim()} hint={t('From the electricity bill.')}>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder={t('e.g. AP-GNT-2026-001')}
            className={`${fieldCls} font-mono max-w-md ${border('consumerNumber')}`}
          />
        </SubPart>

        <SubPart
          num={3}
          required
          title={t('Aadhaar card')}
          done={!!name.trim() && q.done.aadhaarNumber && q.done.aadhaarPhotos}
          hint={t('Type the name and number, then take one photo of the front and one of the back of the card.')}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-base font-bold text-slate-800">{t('Name on the Aadhaar card')}
                <Req />
              </span>
              <input
                value={name}
                // Only letters, spaces and . ' - : a name has no numbers
                onChange={(e) => setName(cleanPersonName(e.target.value))}
                autoComplete="off"
                autoCapitalize="words"
                className={`${fieldCls} ${border('name')}`}
              />
              <span className="block text-sm text-slate-500">{t('Letters only, as printed on the card.')}</span>
            </label>
            {q.aadhaarNumberInput}
          </div>
          <div className="pt-2">{q.aadhaarPhotos}</div>
        </SubPart>

        <SubPart num={4} required title={t('Electricity bill')} done={q.done.bill} hint={t('A clear photo of the latest bill. The consumer number must be readable.')}>
          {q.bill}
        </SubPart>

        <SubPart num={5} required title={t('Mobile number')} done={!!mobile.trim()}>
          <input
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            inputMode="tel"
            autoComplete="off"
            placeholder="98765 43210"
            className={`${fieldCls} max-w-md ${border('mobile')}`}
          />
        </SubPart>

        <SubPart num={6} title={t('Alternate mobile number')} done={!!alternateMobile.trim()} optional hint={t('Another number to reach the family. Leave empty if there is none.')}>
          <input
            value={alternateMobile}
            onChange={(e) => setAlternateMobile(e.target.value)}
            inputMode="tel"
            autoComplete="off"
            placeholder="98765 43210"
            className={`${fieldCls} max-w-md ${border('alternateMobile')}`}
          />
        </SubPart>

        <SubPart num={7} required title={t('Roof')} done={q.done.roof} hint={t('What is the roof made of? Then take photos of the whole roof.')}>
          {q.roof}
        </SubPart>

        <SubPart num={8} required title={t('Shade and surroundings')} done={q.done.shade} hint={t('Look around the roof. Will anything block the sunlight?')}>
          {q.shade}
        </SubPart>

        <SubPart num={9} required title={t('Your decision')} done={q.done.decision} hint={t('Can solar panels be installed at this home?')}>
          {q.decision}
        </SubPart>

        {/* Feasible: the consumer signs the consent form here too, so the survey is complete in one go */}
        {parts.decision === 'Feasible' && (
          <SubPart
            num={10}
            required
            title={t('Consumer consent form')}
            done={consentMissing(parts.consent).length === 0}
            hint={t('Fill in the roof area and caste, then the consumer reads the form and signs on this phone.')}
          >
            <ConsentSection
              consumer={
                {
                  consumerNumber: stampNumber,
                  name,
                  mobile,
                  capacityKw: DEFAULT_CAPACITY_KW,
                  ...address,
                  ...(placeDone ? placeText(place) : {}),
                } as Consumer
              }
              consumerNumber={stampNumber}
              consent={parts.consent}
              collectedBy={currentUser.name}
              onChange={(consent) => setParts((p) => ({ ...p, consent }))}
            />
          </SubPart>
        )}
      </div>

      <div className="pt-5 border-t-2 border-slate-200 space-y-2">
        <p className="text-sm text-slate-600">
          {t('Not finished? "Save as draft" keeps it, and you can edit it later.')}{' '}
          {t('"Complete survey" needs everything marked *: it is sent at once, and the answers cannot be changed after that.')}
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <button type="button" onClick={() => void submit('completed')} disabled={busy} className={btnPrimary}>
            <Lock className="w-5 h-5" />
            {busy ? t('Please wait…') : t('Complete survey')}
            {!busy && <ArrowRight className="w-5 h-5" />}
          </button>
          <button type="button" disabled={busy} onClick={() => void submit('draft')} className={btnBack}>
            <Save className="w-5 h-5" />
            {t('Save as draft')}
          </button>
          <button type="button" onClick={cancel} className={btnBack}>
            {t('Cancel')}
          </button>
        </div>
      </div>
    </form>
  );
};

/** The address of a home already on the list: saved to the home when a box is left */
const HomeAddressEditor: React.FC<{ consumer: Consumer }> = ({ consumer }) => {
  const { t } = useLang();
  const { updateHomeAddress } = useApp();
  const [value, setValue] = useState<HomeAddressInput>(() => ({
    houseNumber: consumer.houseNumber ?? '',
    street: consumer.street ?? '',
    colony: consumer.colony ?? '',
  }));
  const save = () => updateHomeAddress(consumer.consumerNumber, value);
  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
      <div>
        <div className="text-base font-bold text-slate-900">{t('Home address')}</div>
        <div className="text-sm text-slate-600">
          {[consumer.village, consumer.mandal && t('{name} mandal', { name: consumer.mandal }), consumer.district && t('{name} district', { name: consumer.district })]
            .filter(Boolean)
            .join(', ')}
          {' · '}
          {t('Printed on the consent form.')}
        </div>
      </div>
      <AddressFields value={value} onChange={setValue} onBlur={save} houseError={!value.houseNumber.trim()} />
    </div>
  );
};

/* ---------- Screen ---------- */

export const SurveyView: React.FC<{ onGoToInstallation: () => void }> = ({ onGoToInstallation }) => {
  const { t } = useLang();
  const { consumers, currentUser, surveys, installations, updateSurveyDraft, submitSurvey, officeEditSurvey, storageFull, installerNewSurvey } = useApp();
  const isOffice = isOfficeRole(currentUser.role);
  // "New survey" can be switched off on the server (INSTALLER_NEW_SURVEY=false)
  const canStartOwn = currentUser.role === 'Installer' && installerNewSurvey;
  const [openNum, setOpenNum] = useState<string | null>(null);
  const [preview, setPreview] = useState<LabelledPhoto | null>(null);
  // Back closes the photo first, then the open survey, before leaving the screen
  useBackClose(!!openNum, () => setOpenNum(null));
  useBackClose(!!preview, () => setPreview(null));
  const [sendError, setSendError] = useState<string | null>(null);
  const [justSent, setJustSent] = useState<{ message: string; feasible: boolean } | null>(null);
  const [listMsg, setListMsg] = useState<string | null>(null);
  // Head office / office staff changing a completed survey: a copy, saved only when they tap "Save changes"
  const [officeEdit, setOfficeEdit] = useState<SiteSurvey | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  useBackClose(!!officeEdit, () => setOfficeEdit(null));

  // Load the map now, while there is internet, so photos can be checked later without it
  useEffect(() => {
    loadPlaceFinder().catch(() => undefined);
  }, []);

  // Esc closes the photo preview
  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPreview(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview]);

  // Installers see only their own homes; office staff see everyone
  const mine = consumers.filter((c) => currentUser.role !== 'Installer' || c.assignedInstallerId === currentUser.id);
  const toSurvey = mine.filter((c) => needsSurvey(c, surveys, installations));
  const sent = mine
    .map((c) => ({ c, s: surveyFor(surveys, c.consumerNumber) }))
    .filter((x): x is { c: Consumer; s: SiteSurvey } => x.s?.status === 'Submitted');

  const open = (num: string | null) => {
    setOpenNum(num);
    setListMsg(null);
    setSendError(null);
    setJustSent(null);
    setOfficeEdit(null);
    setEditError(null);
    window.scrollTo({ top: 0 });
  };

  const storageWarning = storageFull && (
    <div className="p-4 rounded-xl bg-red-50 border-2 border-red-300 text-red-900 text-base flex items-start gap-3" role="alert">
      <AlertTriangle className="w-6 h-6 flex-shrink-0" />
      <div>
        <div className="font-bold">{t('Phone storage is full')}</div>
        <div className="text-sm mt-0.5">
          {t('Your latest work may not be kept if you close or refresh this page. Send finished surveys now, or remove some photos.')}
        </div>
      </div>
    </div>
  );

  const lightbox = preview && (
    <div
      className="fixed inset-0 bg-black/90 z-[60] flex flex-col p-4 text-white"
      role="dialog"
      aria-modal="true"
      aria-label={t(preview.label, { n: preview.n })}
    >
      <div className="flex justify-between items-center mb-2">
        <div>
          <h4 className="text-base font-bold">{t(preview.label, { n: preview.n })}</h4>
          <p className="text-sm text-slate-300">{t('Taken at {time}', { time: preview.photo.capturedAt })}</p>
              {preview.photo.geo ? (
                <a href={mapsLink(preview.photo.geo)} target="_blank" rel="noopener noreferrer" className="text-sm text-emerald-300 underline">
                  📍 {formatGeo(preview.photo.geo)} · {t('Open in map')}
                </a>
              ) : (
                <p className="text-sm text-amber-300">{t('No location saved with this photo')}</p>
              )}
              <div className="mt-1.5 max-w-xl">
                <PhotoVerification url={preview.photo.url} geo={preview.photo.geo} />
              </div>
        </div>
        <button
          onClick={() => setPreview(null)}
          aria-label={t('Close photo')}
          className="w-12 h-12 bg-white/10 hover:bg-white/20 rounded-full flex items-center justify-center"
        >
          <X className="w-6 h-6" />
        </button>
      </div>
      <div className="flex-1 flex items-center justify-center p-2 min-h-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview.photo.url} alt={t(preview.label, { n: preview.n })} className="max-h-full max-w-full object-contain rounded-lg" />
      </div>
    </div>
  );

  /* ----- List of homes ----- */
  if (!openNum) {
    return (
      <div className="space-y-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-brand-600" />
            {t('Site Survey')}
          </h1>
          <p className="text-base text-slate-600 mt-1">
            {t('Visit the home and check the roof before installing. Only homes you mark Feasible move on to installation.')}
          </p>
        </div>

        {storageWarning}
        {currentUser.role === 'Installer' && <LocationCheck />}

        {canStartOwn && (
          <NewSurvey
            onStarted={(num, msg, openIt) => {
              open(openIt ? num : null);
              setListMsg(msg);
            }}
            onOpenPhoto={setPreview}
          />
        )}

        {listMsg && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-base font-semibold text-emerald-900 flex items-center gap-2" role="status">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            {listMsg}
          </div>
        )}

        <div className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">{t('Homes to survey ({n})', { n: toSurvey.length })}</h2>
          {toSurvey.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-base text-slate-600">
              {canStartOwn
                ? t('No homes are waiting for a survey. Tap "New survey" above to survey any home.')
                : t('No homes are waiting for a survey. Ask the office if you expected one.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {toSurvey.map((c) => {
                const draft = surveyFor(surveys, c.consumerNumber);
                return (
                  <div key={c.id} className="bg-white rounded-2xl border-2 border-slate-200 p-4 space-y-3">
                    <div>
                      <div className="text-lg font-bold text-slate-900">{c.name}</div>
                      <div className="text-base text-slate-600">
                        {c.village}, {c.mandal}
                      </div>
                      <div className="text-sm text-slate-500 font-mono mt-0.5">{c.consumerNumber}</div>
                      {c.mobile && (
                        <a href={`tel:${c.mobile.replace(/\s/g, '')}`} className="text-base font-semibold text-brand-700 underline mt-1 inline-block">
                          {c.mobile}
                        </a>
                      )}
                    </div>
                    <ReopenedNotice survey={draft} />
                    {draft &&
                      (answersLocked(draft) ? (
                        <div className="text-sm font-semibold text-emerald-800 bg-emerald-50 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                          <Lock className="w-4 h-4" />
                          {draft.decision === 'Feasible' && surveyMissing(draft).length
                            ? t('Completed — consent form and sending left')
                            : t('Completed — not sent yet')}
                        </div>
                      ) : (
                        <div className="text-sm font-semibold text-amber-800 bg-amber-50 rounded-lg px-3 py-1.5">
                          {t('Draft — {n} things left', { n: surveyAnswersMissing(draft).length })}
                        </div>
                      ))}
                    <button onClick={() => open(c.consumerNumber)} className={btnPrimary + ' w-full'}>
                      {!draft ? t('Start survey') : answersLocked(draft) ? t('Open survey') : t('Edit draft')}
                      {!draft || answersLocked(draft) ? <ArrowRight className="w-5 h-5" /> : <Pencil className="w-5 h-5" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {sent.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">{t('Surveys sent ({n})', { n: sent.length })}</h2>
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {sent.map(({ c, s }) => (
                <button
                  key={c.id}
                  onClick={() => open(c.consumerNumber)}
                  className="w-full text-left p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                >
                  <div>
                    <div className="text-base font-bold text-slate-900">{c.name}</div>
                    <div className="text-sm text-slate-500">
                      {c.village} · {c.consumerNumber} · {s.submittedAt}
                    </div>
                  </div>
                  <DecisionBadge decision={s.decision} />
                </button>
              ))}
            </div>
          </div>
        )}
        {lightbox}
      </div>
    );
  }

  /* ----- One home ----- */
  const consumer = consumers.find((c) => c.consumerNumber === openNum);
  const survey = surveyFor(surveys, openNum);
  const isSent = survey?.status === 'Submitted';
  const update = (change: (s: SiteSurvey) => SiteSurvey) => {
    setSendError(null);
    updateSurveyDraft(openNum, change);
  };

  const header = (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <button onClick={() => open(null)} className="text-base font-semibold text-brand-700 flex items-center gap-1.5">
        <ArrowLeft className="w-5 h-5" />
        {t('All surveys')}
      </button>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{consumer?.name}</h1>
          <p className="text-base text-slate-600">
            {consumer?.village}, {consumer?.mandal} · <span className="font-mono text-sm">{openNum}</span>
          </p>
        </div>
        {isSent && <DecisionBadge decision={survey?.decision} large />}
      </div>
      {consumer?.addedByInstaller && (
        <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          {isOfficeRole(currentUser.role)
            ? t('Added by the installer: this home was not in the consumer list. Please check its details.')
            : t('You added this home. The office will check its details.')}
        </div>
      )}
      {listMsg && (
        <div className="text-base font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex items-center gap-2" role="status">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          {listMsg}
        </div>
      )}
    </div>
  );

  // Just sent: clear next step
  if (justSent) {
    return (
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
        <div
          className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
            justSent.feasible ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'
          }`}
        >
          {justSent.feasible ? <CheckCircle2 className="w-9 h-9" /> : <XCircle className="w-9 h-9" />}
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {justSent.feasible ? t('Feasible — ready to install') : t('Not feasible — no installation')}
          </h2>
          <p className="text-base text-slate-600 mt-2">{justSent.message}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {justSent.feasible && (
            <button onClick={onGoToInstallation} className={btnPrimary}>
              {t('Go to installation')}
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
          <button onClick={() => open(null)} className={btnBack}>
            {t('Back to all surveys')}
          </button>
        </div>
      </div>
    );
  }

  // Head office / office staff changing a completed survey
  if (officeEdit && survey) {
    const saveChanges = () => {
      const res = officeEditSurvey(openNum, officeEdit);
      if (!res.success) {
        setEditError(res.message);
        return;
      }
      setOfficeEdit(null);
      setEditError(null);
      setListMsg(res.message);
      window.scrollTo({ top: 0 });
    };
    return (
      <div className="space-y-5">
        {header}
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-base text-blue-900 flex items-start gap-2">
          <Pencil className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>
            {t('You are changing a completed survey. The installer cannot change it; your name is saved with the changes.')}
            {isSent && <span className="block text-sm mt-0.5">{t('This survey was sent, so its decision stays the same. To change the decision, use "Reopen survey".')}</span>}
          </span>
        </div>
        <Section num={1} title={t('Survey')} done={surveyAnswersMissing(officeEdit).length === 0} hint={t('Aadhaar, electricity bill, roof, shade and your decision.')}>
          {consumer && <HomeAddressEditor key={consumer.consumerNumber} consumer={consumer} />}
          <SurveyFields
            s={officeEdit}
            update={(change) => {
              setEditError(null);
              setOfficeEdit((d) => (d ? change(d) : d));
            }}
            stampNumber={openNum}
            homePlace={consumer}
            onOpenPhoto={setPreview}
          />
        </Section>
        <div className="bg-white rounded-2xl border-2 border-slate-200 p-4 sm:p-6 space-y-4">
          {editError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-base text-red-900" role="alert">
              {editError}
            </div>
          )}
          <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
            <button onClick={() => setOfficeEdit(null)} className={btnBack}>
              {t('Cancel')}
            </button>
            <button onClick={saveChanges} className={btnPrimary}>
              <Save className="w-5 h-5" />
              {t('Save changes')}
            </button>
          </div>
        </div>
        {lightbox}
      </div>
    );
  }

  const editButton = isOffice && survey && (
    <button
      onClick={() => {
        setOfficeEdit(survey);
        setEditError(null);
        window.scrollTo({ top: 0 });
      }}
      className={btnBack}
    >
      <Pencil className="w-5 h-5" />
      {t('Edit survey')}
    </button>
  );
  const editedNote = survey?.officeEditedBy && (
    <p className="text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
      {t('Changed by {name} on {time}', { name: survey.officeEditedBy, time: survey.officeEditedAt ?? '' })}
    </p>
  );

  // Already sent: read only
  if (isSent && survey) {
    return (
      <div className="space-y-6">
        {header}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-3">
          <p className="text-sm text-slate-600">
            {isOffice
              ? t('This survey has been sent. You can change its answers, or reopen it if it needs to be done again.')
              : t('This survey has been sent and can no longer be changed.')}
          </p>
          {editedNote}
          <SurveySummary survey={survey} onOpenPhoto={setPreview} />
          {editButton}
          <ReopenSurveyControl
            survey={survey}
            onReopened={(msg) => {
              open(null);
              setListMsg(msg);
            }}
          />
        </div>
        {lightbox}
      </div>
    );
  }

  const s: SiteSurvey = survey ?? {
    id: '',
    consumerNumber: openNum,
    surveyorId: currentUser.id,
    surveyorName: currentUser.name,
    status: 'Draft',
    startedAt: '',
    roofPhotos: [],
    shadeSources: [],
    surroundingsPhotos: [],
  };
  const missing = surveyMissing(s, t);
  const locked = answersLocked(s);
  // The house number is part of Part 1 too (it is kept on the home, not the survey)
  const noHouseNumber = !!consumer && !consumer.houseNumber?.trim();
  const sendMissing = [...(noHouseNumber ? [t('House number')] : []), ...missing];

  const handleSend = () => {
    if (sendMissing.length) return;
    const confirmText =
      s.decision === 'Feasible'
        ? t('Complete this survey as FEASIBLE? It is sent, and the home moves on to installation. The answers cannot be changed after this.')
        : t('Complete this survey as NOT FEASIBLE? It is sent, this home will not be installed and the office will be told. The answers cannot be changed after this.');
    if (!window.confirm(confirmText)) return;
    const res = submitSurvey(openNum);
    if (!res.success) {
      setSendError(res.message);
      return;
    }
    setJustSent({ message: res.message, feasible: s.decision === 'Feasible' });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-5">
      {header}
      <ReopenedNotice survey={survey} />
      {storageWarning}
      {currentUser.role === 'Installer' && !locked && <LocationCheck />}
      <p className="text-base text-slate-600 px-1">
        {locked
          ? s.decision === 'Feasible'
            ? t('The answers are saved and cannot be changed. Now fill in the consent form and send the survey.')
            : t('The answers are saved and cannot be changed. Check once and send the survey.')
          : t('Fill in what you can and tap "Save as draft" to finish later. When everything marked * is filled in, tap "Complete survey": it is sent, and the answers cannot be changed after that.')}
      </p>

      <Section
        num={1}
        title={t('Survey')}
        done={locked ? surveyFirstPartDone(s) : sendMissing.length === 0}
        hint={t('Aadhaar, electricity bill, roof, shade, your decision and, if feasible, the consent form.')}
      >
        {locked ? (
          <div className="space-y-3">
            {/* Older homes may have no house number yet: it can still be added once */}
            {noHouseNumber && consumer && <HomeAddressEditor key={consumer.consumerNumber} consumer={consumer} />}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 flex items-center gap-2">
              <Lock className="w-4 h-4 flex-shrink-0" />
              {isOffice
                ? t('Completed. The installer cannot change these answers; you can.')
                : t('Completed. These answers cannot be changed. If something is wrong, ask the office.')}
            </div>
            {editedNote}
            <SurveySummary survey={s} onOpenPhoto={setPreview} answersOnly />
            {editButton}
          </div>
        ) : (
          <div className="space-y-4">
            {consumer && <HomeAddressEditor key={consumer.consumerNumber} consumer={consumer} />}
            <SurveyFields s={s} update={update} stampNumber={openNum} homePlace={consumer} onOpenPhoto={setPreview} />
            {/* Feasible: the consumer signs the consent form in the same step, then the survey is complete */}
            {s.decision === 'Feasible' && (
              <SubPart
                required
                title={t('Consumer consent form')}
                done={consentMissing(s.consent).length === 0}
                hint={t('Fill in the roof area and caste, then the consumer reads the form and signs on this phone.')}
              >
                <ConsentSection
                  consumer={consumer}
                  consumerNumber={openNum}
                  consent={s.consent}
                  collectedBy={currentUser.name}
                  onChange={(consent) => update((d) => ({ ...d, consent }))}
                />
              </SubPart>
            )}
          </div>
        )}
      </Section>

      {!locked && (
        <div className="bg-white rounded-2xl border-2 border-slate-200 p-4 sm:p-6 space-y-4">
          {sendMissing.length > 0 ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-base text-amber-900">
              <div className="font-bold mb-1">{t('Still needed before the survey can be completed:')}</div>
              <ul className="list-disc pl-5 space-y-0.5">
                {sendMissing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-base font-semibold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5" />
              {t('Everything is filled in. Check once, then complete the survey. After that the answers cannot be changed.')}
            </div>
          )}
          {sendError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-900" role="alert">
              {sendError}
            </div>
          )}
          <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
            {/* What is filled in is already kept as it is typed; this just goes back to the list */}
            <button
              onClick={() => {
                open(null);
                setListMsg(t('Saved as draft. Tap "Edit draft" on the home to finish it.'));
              }}
              className={btnBack}
            >
              <Save className="w-5 h-5" />
              {t('Save as draft')}
            </button>
            <button
              onClick={handleSend}
              disabled={sendMissing.length > 0}
              className={btnPrimary.replace('bg-brand-600 hover:bg-brand-700', 'bg-emerald-600 hover:bg-emerald-700')}
            >
              <CheckCircle2 className="w-5 h-5" />
              {t('Complete survey')}
            </button>
          </div>
        </div>
      )}

      {locked && s.decision === 'Feasible' && (
        <Section
          num={2}
          title={t('Consumer consent form')}
          done={consentMissing(s.consent).length === 0}
          hint={t('The APSPDCL consent form. Fill in the details, then the consumer reads it and signs on this phone.')}
        >
          <ConsentSection
            consumer={consumer}
            consumerNumber={openNum}
            consent={s.consent}
            collectedBy={currentUser.name}
            onChange={(consent) => update((d) => ({ ...d, consent }))}
          />
        </Section>
      )}

      {/* Send */}
      {locked && (
      <div className="bg-white rounded-2xl border-2 border-slate-200 p-4 sm:p-6 space-y-4">
        {sendMissing.length > 0 ? (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-base text-amber-900">
            <div className="font-bold mb-1">{t('Before you can send, please finish:')}</div>
            <ul className="list-disc pl-5 space-y-0.5">
              {sendMissing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-base font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            {t('Everything is filled in. Check once and send.')}
          </div>
        )}
        {sendError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-900" role="alert">
            {sendError}
          </div>
        )}
        <div className="flex flex-col-reverse sm:flex-row justify-between gap-3">
          <button onClick={() => open(null)} className={btnBack}>
            <ArrowLeft className="w-5 h-5" />
            {t('Save and go back')}
          </button>
          <button
            onClick={handleSend}
            disabled={sendMissing.length > 0}
            className={btnPrimary.replace('bg-brand-600 hover:bg-brand-700', 'bg-emerald-600 hover:bg-emerald-700')}
          >
            <Send className="w-5 h-5" />
            {t('Send survey')}
          </button>
        </div>
      </div>
      )}

      {lightbox}
    </div>
  );
};
