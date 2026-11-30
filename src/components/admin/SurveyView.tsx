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
} from 'lucide-react';
import { noTranslate, useLang } from '@/i18n/LanguageContext';
import { useApp } from '@/context/AppContext';
import { isOfficeRole } from '@/lib/access';
import { Consumer, SiteSurvey, SurveyPhoto } from '@/types';
import {
  MAX_EXTRA_PHOTOS,
  ROOF_TYPES,
  SHADE_LEVELS,
  SHADE_SOURCES,
  consentMissing,
  hasAadhaarLast4,
  needsSurvey,
  surveyFirstPartDone,
  surveyFor,
  surveyMissing,
} from '@/lib/survey';
import { DEFAULT_CAPACITY_KW } from '@/lib/company';
import { CameraCapture } from '@/components/camera/CameraCapture';
import { PhotoVerification } from '@/components/camera/PhotoVerification';
import { consumerAddress, formatGeo, hasGeo, mapsLink } from '@/lib/geoPhoto';
import { villageLabel, villagesOf } from '@/lib/workArea';
import { ConsentSection } from './ConsentForm';
import { DecisionBadge, LabelledPhoto, ReopenedNotice, ReopenSurveyControl, SurveySummary } from './SurveySummary';

const btnPrimary =
  'px-6 py-3 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-base font-bold flex items-center justify-center gap-2 shadow-sm transition-colors disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed';
const btnBack =
  'px-5 py-3 border border-slate-300 rounded-xl text-base font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2';

const now = () => new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/* ---------- Photo taking ---------- */

/** One big button that opens the in-app camera. Photos cannot be uploaded from the phone. */
const PhotoPicker: React.FC<{ onPicked: (photo: SurveyPhoto) => void; title: string; stampLabel: string; stampAddress?: string }> = ({
  onPicked,
  title,
  stampLabel,
  stampAddress,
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
          stampAddress={stampAddress}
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

/** One question inside the survey's first part */
const SubPart: React.FC<{ title: string; done: boolean; hint?: string; children: React.ReactNode }> = ({ title, done, hint, children }) => {
  const { t } = useLang();
  return (
    <div className="space-y-3 pt-5 border-t border-slate-200 first:pt-0 first:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-slate-900">{title}</h4>
          {hint && <p className="text-sm text-slate-600 mt-0.5">{hint}</p>}
        </div>
        <span className={`text-sm font-bold whitespace-nowrap ${done ? 'text-emerald-700' : 'text-slate-400'}`}>{done ? t('✓ Done') : t('To do')}</span>
      </div>
      {children}
    </div>
  );
};

/**
 * Everything the installer checks at the home, on one screen.
 * Used by the "New survey" screen (before the home is saved) and by the survey page.
 */
const SurveyFields: React.FC<{
  s: SiteSurvey;
  update: (change: (s: SiteSurvey) => SiteSurvey) => void;
  /** Consumer number printed on each photo */
  stampNumber: string;
  stampAddress?: string;
  onOpenPhoto: (p: LabelledPhoto) => void;
  /** When set, photos cannot be taken yet and this says why */
  photosLockedReason?: string;
}> = ({ s, update, stampNumber, stampAddress, onOpenPhoto, photosLockedReason }) => {
  const { t } = useLang();
  const shadeDone = !!s.shadeLevel && (s.shadeLevel === 'None' || s.shadeSources.length > 0) && s.surroundingsPhotos.length > 0;
  const decisionDone = !!s.decision && (s.decision === 'Feasible' || !!s.decisionNote?.trim());

  const locked = photosLockedReason && <div className="text-sm font-semibold text-amber-800 bg-amber-50 rounded-lg px-3 py-2 max-w-md">{photosLockedReason}</div>;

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
                stampAddress={stampAddress}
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

  const singlePhoto = (key: 'billPhoto' | 'aadhaarPhoto', label: string) => {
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
            stampAddress={stampAddress}
            onPicked={(photo) => update((d) => ({ ...d, [key]: photo }))}
          />
        </div>
      )
    );
  };

  const last4 = s.consent?.aadhaarLast4 || '';
  const setLast4 = (v: string) =>
    update((d) =>
      v === (d.consent?.aadhaarLast4 || '')
        ? d
        : // The number is printed on the consent form, so a change means the consumer signs again
          { ...d, consent: { ...d.consent, aadhaarLast4: v || undefined, signature: undefined, signedAt: undefined } }
    );

  return (
    <div className="space-y-5">
      <SubPart
        title={t('Aadhaar card')}
        done={hasAadhaarLast4(s) && !!s.aadhaarPhoto}
        hint={t('Photo of the front of the card. The consumer may cover the first 8 digits with a finger or paper.')}
      >
        <label className="block space-y-1.5 max-w-xs">
          <span className="text-base font-bold text-slate-800">{t('Aadhaar number: last 4 digits')}</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            value={last4}
            onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="1234"
            className={`${fieldCls} font-mono tracking-widest ${last4 && last4.length < 4 ? 'border-red-400' : 'border-slate-300'}`}
          />
          <span className="block text-sm text-slate-500">{t('Only the last 4 digits are kept.')}</span>
        </label>
        {singlePhoto('aadhaarPhoto', 'Aadhaar card')}
      </SubPart>

      <SubPart title={t('Electricity bill')} done={!!s.billPhoto} hint={t('A clear photo of the latest bill. The consumer number must be readable.')}>
        {singlePhoto('billPhoto', 'Electricity bill')}
      </SubPart>

      <SubPart title={t('Roof')} done={!!s.roofType && s.roofPhotos.length > 0} hint={t('What is the roof made of? Then take photos of the whole roof.')}>
        <ChoiceGrid options={ROOF_TYPES} value={s.roofType} onChange={(v) => update((d) => ({ ...d, roofType: v }))} />
        {(s.roofType === 'Mud' || s.roofType === 'Sheds') && (
          <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            {t('Check carefully that this roof is strong enough to hold the panels and stand.')}
          </div>
        )}
        {extraPhotos('roofPhotos', 'Roof photo {n}')}
      </SubPart>

      <SubPart title={t('Shade and surroundings')} done={shadeDone} hint={t('Look around the roof. Will anything block the sunlight?')}>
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
      </SubPart>

      <SubPart title={t('Your decision')} done={decisionDone} hint={t('Can solar panels be installed at this home?')}>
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
      </SubPart>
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
const pendingKey = (userId: string) => `SOLAR_TRACKER_NEW_SURVEY_V1_${userId}`;
interface PendingNewSurvey {
  number: string;
  name: string;
  mobile: string;
  villageId: string;
  placeText: { village: string; mandal: string; district: string };
  ula: string;
  parts: SiteSurvey;
}

/**
 * A big "New survey" button. It opens one screen with the home's details and the whole survey
 * (Aadhaar, bill, roof, shade, decision). The office does not need to assign the home first.
 */
const NewSurvey: React.FC<{ onStarted: (consumerNumber: string, message: string) => void; onOpenPhoto: (p: LabelledPhoto) => void }> = ({
  onStarted,
  onOpenPhoto,
}) => {
  const { t } = useLang();
  const { startOwnSurvey, villages, currentUser, surveyVillageCheck } = useApp();
  // With the village check on hold, the installer types where the home is
  const typePlace = !surveyVillageCheck;
  const myVillages = villagesOf(currentUser, villages);
  const firstVillage = myVillages.length === 1 ? myVillages[0].id : '';
  const [formOpen, setFormOpen] = useState(false);
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [villageId, setVillageId] = useState(firstVillage);
  const [placeText, setPlaceText] = useState({ village: '', mandal: '', district: '' });
  const [ula, setUla] = useState('');
  const [parts, setParts] = useState<SiteSurvey>(() => emptyParts(currentUser.id, currentUser.name));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [notKept, setNotKept] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const village = myVillages.find((v) => v.id === villageId);

  // Bring back a New survey that was not saved yet
  useEffect(() => {
    try {
      const raw = localStorage.getItem(pendingKey(currentUser.id));
      if (raw) {
        const p = JSON.parse(raw) as PendingNewSurvey;
        setNumber(p.number);
        setName(p.name);
        setMobile(p.mobile);
        setVillageId(p.villageId || firstVillage);
        setPlaceText(p.placeText);
        setUla(p.ula);
        setParts(p.parts);
        setFormOpen(true);
      }
    } catch {
      /* nothing kept */
    }
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id]);

  // Keep it on the phone as the installer fills it in
  useEffect(() => {
    if (!loaded || !formOpen) return;
    const p: PendingNewSurvey = { number, name, mobile, villageId, placeText, ula, parts };
    try {
      localStorage.setItem(pendingKey(currentUser.id), JSON.stringify(p));
      setNotKept(false);
    } catch {
      setNotKept(true);
    }
  }, [loaded, formOpen, number, name, mobile, villageId, placeText, ula, parts, currentUser.id]);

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
    setVillageId(firstVillage);
    setPlaceText({ village: '', mandal: '', district: '' });
    setUla('');
    setParts(emptyParts(currentUser.id, currentUser.name));
    setError(null);
  };

  const hasWork =
    !!(number || name || mobile || ula || parts.consent?.aadhaarLast4 || parts.billPhoto || parts.aadhaarPhoto || parts.roofType || parts.shadeLevel || parts.decision) ||
    parts.roofPhotos.length > 0 ||
    parts.surroundingsPhotos.length > 0;

  const cancel = () => {
    if (hasWork && !window.confirm(t('Throw away this new survey? The details and photos you added will be removed.'))) return;
    close();
  };

  const submit = async () => {
    if (busy) return;
    const missing = !number.trim()
      ? 'consumerNumber'
      : !name.trim()
      ? 'name'
      : !mobile.trim()
      ? 'mobile'
      : typePlace && !placeText.village.trim()
      ? 'village'
      : typePlace && !placeText.mandal.trim()
      ? 'mandal'
      : typePlace && !placeText.district.trim()
      ? 'district'
      : !typePlace && !villageId
      ? 'villageId'
      : null;
    if (missing) {
      setError({ message: t("Please fill in all the home's details at the top."), field: missing });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setBusy(true);
    setError(null);
    const res = await startOwnSurvey(number, { name, mobile, villageId: typePlace ? '' : villageId, ...placeText, ula }, parts);
    setBusy(false);
    if (!res.ok) {
      setError({ message: res.message, field: res.field });
      return;
    }
    close();
    onStarted(
      res.consumer.consumerNumber,
      res.alreadySent
        ? t("This home's survey was already sent, so nothing new was saved.")
        : res.alreadyYours
        ? t('This home was already on your list. What you filled in is saved.')
        : t('Saved. Check the survey below, then send it.')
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

  if (!typePlace && !myVillages.length) {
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
  const place = typePlace ? placeText : village ? { village: village.name, mandal: village.mandal, district: village.district } : undefined;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="bg-white rounded-2xl border-2 border-brand-200 p-4 sm:p-5 space-y-5"
    >
      <div>
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-5 h-5 text-brand-600" />
          {t('New survey')}
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">{t("Fill in the home's details from the electricity bill, then do the survey on this same screen.")}</p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-base font-semibold text-red-900 flex items-start gap-2" role="alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <span>
            {error.message}
            {!error.field && !notKept && <span className="block text-sm font-normal mt-0.5">{t('What you filled in stays on this phone. Try again in a moment.')}</span>}
          </span>
        </div>
      )}
      {notKept && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm font-semibold text-amber-900 flex items-start gap-2" role="alert">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          {t('Phone storage is full, so this new survey is not kept if you close the page. Save it before you leave this screen.')}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-base font-bold text-slate-900">{t("Home's details")}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-base font-bold text-slate-800">{t('Consumer number')}</span>
            <input
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder={t('e.g. AP-GNT-2026-001')}
              className={`${fieldCls} font-mono ${border('consumerNumber')}`}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-bold text-slate-800">{t('Name on the bill')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={`${fieldCls} ${border('name')}`} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-base font-bold text-slate-800">{t('Mobile number')}</span>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              inputMode="tel"
              autoComplete="off"
              placeholder="98765 43210"
              className={`${fieldCls} ${border('mobile')}`}
            />
          </label>
          {typePlace ? (
            <>
              {(['village', 'mandal', 'district'] as const).map((f) => (
                <label key={f} className="block space-y-1.5">
                  <span className="text-base font-bold text-slate-800">{t(f === 'village' ? 'Village' : f === 'mandal' ? 'Mandal' : 'District')}</span>
                  <input
                    value={placeText[f]}
                    onChange={(e) => setPlaceText((p) => ({ ...p, [f]: e.target.value }))}
                    autoComplete="off"
                    className={`${fieldCls} ${border(f)}`}
                  />
                </label>
              ))}
            </>
          ) : (
            <label className="block space-y-1.5">
              <span className="text-base font-bold text-slate-800">{t('Village')}</span>
              <select value={villageId} onChange={(e) => setVillageId(e.target.value)} className={`${fieldCls} ${border('villageId')}`}>
                <option value="">{t('Choose village')}</option>
                {myVillages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {villageLabel(v)}
                  </option>
                ))}
              </select>
              {village && (village.mandal || village.district) && (
                <span className="block text-sm text-slate-500">{[village.mandal, village.district].filter(Boolean).join(', ')}</span>
              )}
            </label>
          )}
          <label className="block space-y-1.5">
            <span className="text-base font-bold text-slate-800">{t('Application (ULA) number')}</span>
            <input value={ula} onChange={(e) => setUla(e.target.value)} autoComplete="off" className={`${fieldCls} font-mono border-slate-300`} />
            <span className="block text-sm text-slate-500">{t('Leave empty if the applicant does not have it yet.')}</span>
          </label>
          <div className="block space-y-1.5">
            <span className="text-base font-bold text-slate-800">{t('Solar size')}</span>
            <div className="px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-xl text-base font-semibold text-slate-700">
              {DEFAULT_CAPACITY_KW} kW
            </div>
            <span className="block text-sm text-slate-500">{t('The same for every home. No need to type it.')}</span>
          </div>
        </div>
      </div>

      <div className="pt-5 border-t-2 border-slate-200">
        <SurveyFields
          s={parts}
          update={(change) => setParts((p) => change(p))}
          stampNumber={number.trim().toUpperCase()}
          stampAddress={consumerAddress(place)}
          onOpenPhoto={onOpenPhoto}
          photosLockedReason={number.trim() ? undefined : t('Type the consumer number at the top first. It is printed on every photo.')}
        />
      </div>

      <div className="pt-5 border-t-2 border-slate-200 space-y-2">
        <p className="text-sm text-slate-600">
          {parts.decision === 'Feasible'
            ? t('After saving, the consumer signs the consent form, then you send the survey.')
            : t('After saving, check the survey once and send it.')}
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? t('Please wait…') : t('Save and continue')}
            {!busy && <ArrowRight className="w-5 h-5" />}
          </button>
          <button type="button" onClick={cancel} className={btnBack}>
            {t('Cancel')}
          </button>
        </div>
      </div>
    </form>
  );
};

/* ---------- Screen ---------- */

export const SurveyView: React.FC<{ onGoToInstallation: () => void }> = ({ onGoToInstallation }) => {
  const { t } = useLang();
  const { consumers, currentUser, surveys, installations, updateSurveyDraft, submitSurvey, storageFull, installerNewSurvey } = useApp();
  // "New survey" can be switched off on the server (INSTALLER_NEW_SURVEY=false)
  const canStartOwn = currentUser.role === 'Installer' && installerNewSurvey;
  const [openNum, setOpenNum] = useState<string | null>(null);
  const [preview, setPreview] = useState<LabelledPhoto | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [justSent, setJustSent] = useState<{ message: string; feasible: boolean } | null>(null);
  const [listMsg, setListMsg] = useState<string | null>(null);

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

        {canStartOwn && (
          <NewSurvey
            onStarted={(num, msg) => {
              open(num);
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
                    {draft && (
                      <div className="text-sm font-semibold text-amber-800 bg-amber-50 rounded-lg px-3 py-1.5">
                        {t('Started — {n} things left', { n: surveyMissing(draft).length })}
                      </div>
                    )}
                    <button onClick={() => open(c.consumerNumber)} className={btnPrimary + ' w-full'}>
                      {draft ? t('Continue survey') : t('Start survey')}
                      <ArrowRight className="w-5 h-5" />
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

  // Already sent: read only
  if (isSent && survey) {
    return (
      <div className="space-y-6">
        {header}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-3">
          <p className="text-sm text-slate-600">
            {isOfficeRole(currentUser.role)
              ? t('This survey has been sent. Office staff can reopen it if it needs to be done again.')
              : t('This survey has been sent and can no longer be changed.')}
          </p>
          <SurveySummary survey={survey} onOpenPhoto={setPreview} />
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

  const handleSend = () => {
    if (missing.length) return;
    const confirmText =
      s.decision === 'Feasible'
        ? t('Send this survey as FEASIBLE? The home will move on to installation. You cannot change it after sending.')
        : t('Send this survey as NOT FEASIBLE? This home will not be installed and the office will be told. You cannot change it after sending.');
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
      <p className="text-base text-slate-600 px-1">
        {s.decision === 'Feasible'
          ? t('Fill in both parts. Your work is saved as you go.')
          : t('Fill in the survey below. Your work is saved as you go.')}
      </p>

      <Section num={1} title={t('Survey')} done={surveyFirstPartDone(s)} hint={t('Aadhaar, electricity bill, roof, shade and your decision.')}>
        <SurveyFields s={s} update={update} stampNumber={openNum} stampAddress={consumerAddress(consumer)} onOpenPhoto={setPreview} />
      </Section>

      {s.decision === 'Feasible' && (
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
      <div className="bg-white rounded-2xl border-2 border-slate-200 p-4 sm:p-6 space-y-4">
        {missing.length > 0 ? (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-base text-amber-900">
            <div className="font-bold mb-1">{t('Before you can send, please finish:')}</div>
            <ul className="list-disc pl-5 space-y-0.5">
              {missing.map((m) => (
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
            disabled={missing.length > 0}
            className={btnPrimary.replace('bg-brand-600 hover:bg-brand-700', 'bg-emerald-600 hover:bg-emerald-700')}
          >
            <Send className="w-5 h-5" />
            {t('Send survey')}
          </button>
        </div>
      </div>

      {lightbox}
    </div>
  );
};
