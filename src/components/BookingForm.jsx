import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, ShieldAlert, ShieldCheck, AlertCircle } from 'lucide-react';
import { useLang, translate } from '../i18n/LanguageContext.jsx';
import { supabase, DOCS_BUCKET } from '../lib/supabase.js';
import {
  EXT_BY_MIME, MAX_FILE_BYTES, addMonthsISO, fmtDate, formatETB, isISODate, isValidName,
  isValidPassport, isValidPhone, normalizePassport, normalizePhone, seatsLeft, wholeMonthsBetween,
} from '../lib/utils.js';
import FileField from './FileField.jsx';

const METHODS = ['Telebirr', 'CBE', 'Awash', 'Abyssinia'];
const DOCS = ['passport', 'photo', 'receipt'];
// Folder names are enforced by the Phase 1 storage + table policies.
const FOLDER = { passport: 'passports', photo: 'photos', receipt: 'receipts' };
const EMPTY = { fullName: '', phone: '', passportNumber: '', passportExpiry: '', paymentMethod: '', deposit: '' };

const months = (lang, n) => translate(lang, n === 1 ? 'unit.month.one' : 'unit.month.other', { n });

function fileError(file, imageOnly) {
  if (!file) return 'err.fileRequired';
  if (file.size > MAX_FILE_BYTES) return 'err.fileSize';
  if (!EXT_BY_MIME[file.type] || (imageOnly && file.type === 'application/pdf')) return imageOnly ? 'err.fileTypeImage' : 'err.fileType';
  return null;
}

function mapSubmitError(err) {
  const msg = (err?.cause?.message ?? err?.message ?? '').toLowerCase();
  const isNetwork = err?.name === 'TypeError' || msg.includes('failed to fetch') || msg.includes('network');
  if (err?.stage === 'upload') return isNetwork ? 'err.network' : 'err.upload';
  if (err?.code === '23505') return 'err.duplicate';
  if (msg.includes('fully booked')) return 'err.full';
  if (msg.includes('closed')) return 'err.closed';
  if (msg.includes('6 months') || err?.code === '23514') return msg.includes('deposit') ? 'err.deposit' : 'err.passportRule';
  if (err?.code === '23503') return 'err.package';
  return isNetwork ? 'err.network' : 'err.generic';
}

function Field({ label, hint, error, htmlFor, children }) {
  const { t } = useLang();
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block font-medium">{label}</label>
      {children}
      {hint && !error && <p className="mt-1.5 text-sm text-stone-600">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-sm font-medium text-red-700">{t(error)}</p>}
    </div>
  );
}

function Group({ title, children }) {
  return (
    <fieldset className="grid gap-5 border-t border-stone-200 py-7 first:border-t-0 first:pt-0 sm:grid-cols-2">
      <legend className="mb-5 float-left w-full font-display text-xl text-pine-900 sm:col-span-2">{title}</legend>
      {children}
    </fieldset>
  );
}

// Bilingual on purpose: this is the one message people must not misread.
function PassportWarning({ check, batch, expiry, lang }) {
  const other = lang === 'am' ? 'en' : 'am';
  const body = (l) => {
    const p = {
      expiry: fmtDate(expiry, l), departure: fmtDate(batch.departure_date, l),
      min: fmtDate(check.min, l), months: months(l, check.months),
    };
    return (
      <>
        <p className="font-bold">{translate(l, 'pp.title')}</p>
        <p>{translate(l, 'pp.rule')}</p>
        <p>{translate(l, check.beforeDeparture ? 'pp.before' : 'pp.after', p)}</p>
        <p>{translate(l, 'pp.action', p)}</p>
      </>
    );
  };
  return (
    <div role="alert" className="rounded-xl border-2 border-red-600 bg-red-50 p-4 text-red-900 sm:col-span-2">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-1 h-6 w-6 shrink-0 text-red-600" aria-hidden="true" />
        <div className="space-y-1.5">
          <div lang={lang} className="space-y-1.5">{body(lang)}</div>
          <div lang={other} className="mt-3 space-y-1.5 border-t border-red-300 pt-3 text-sm">{body(other)}</div>
        </div>
      </div>
    </div>
  );
}

export default function BookingForm({ catalog, selection, onSelect, onSubmitted, onTrack }) {
  const { t, lang } = useLang();
  const { batches, packages } = catalog;
  const [values, setValues] = useState(EMPTY);
  const [files, setFiles] = useState({ passport: null, photo: null, receipt: null });
  const [touched, setTouched] = useState({});
  const [attempted, setAttempted] = useState(false);
  const [phase, setPhase] = useState({ name: 'idle', done: 0 });
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState(null);
  const uploaded = useRef({}); // doc -> { file, path }: a retry never re-uploads a file that already went through

  const batch = batches.find((b) => b.id === selection.batchId);
  const batchPackages = packages.filter((p) => p.batch_id === selection.batchId);
  const pkg = batchPackages.find((p) => p.id === selection.packageId);
  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const blur = (k) => () => setTouched((x) => ({ ...x, [k]: true }));

  // ---- 6-month rule: same arithmetic as the database trigger ----
  const check = useMemo(() => {
    if (!batch || !isISODate(values.passportExpiry)) return null;
    const min = addMonthsISO(batch.departure_date, 6);
    return {
      min,
      ok: values.passportExpiry >= min,
      months: wholeMonthsBetween(batch.departure_date, values.passportExpiry),
      beforeDeparture: values.passportExpiry <= batch.departure_date,
    };
  }, [batch, values.passportExpiry]);

  const errors = useMemo(() => {
    const e = {};
    if (!batch) e.batch = 'err.required';
    else if (seatsLeft(batch) <= 0) e.batch = 'err.batchFull';
    if (!pkg) e.pkg = 'err.required';
    if (!isValidName(values.fullName.trim().replace(/\s+/g, ' '))) e.fullName = values.fullName.trim() ? 'err.name' : 'err.required';
    if (!isValidPhone(normalizePhone(values.phone))) e.phone = values.phone.trim() ? 'err.phone' : 'err.required';
    if (!isValidPassport(normalizePassport(values.passportNumber))) e.passportNumber = values.passportNumber.trim() ? 'err.passport' : 'err.required';
    if (!isISODate(values.passportExpiry)) e.passportExpiry = 'err.required';
    if (!values.paymentMethod) e.paymentMethod = 'err.required';
    const dep = Number(values.deposit);
    if (!(dep > 0) || (pkg && dep > Number(pkg.price_etb))) e.deposit = values.deposit === '' ? 'err.required' : 'err.deposit';
    for (const d of DOCS) {
      const err = fileError(files[d], d === 'photo');
      if (err) e[d] = err;
    }
    return e;
  }, [batch, pkg, values, files]);

  const show = (k) => ((attempted || touched[k]) ? errors[k] : undefined);
  const blocked = Boolean(check && !check.ok);
  const busy = phase.name !== 'idle';

  function chooseBatch(e) {
    const batchId = e.target.value;
    const keep = packages.find((p) => p.id === selection.packageId && p.batch_id === batchId);
    onSelect({ batchId, packageId: keep ? keep.id : '' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setAttempted(true);
    setSubmitError('');
    if (Object.keys(errors).length || blocked) {
      document.querySelector('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    try {
      setPhase({ name: 'uploading', done: 0 });
      const paths = {};
      let done = 0;
      const results = await Promise.allSettled(DOCS.map(async (doc) => {
        const file = files[doc];
        const prev = uploaded.current[doc];
        if (prev && prev.file === file) {
          paths[doc] = prev.path;
        } else {
          // Unguessable name; no passport number in the path (see README).
          const path = `${FOLDER[doc]}/${crypto.randomUUID()}.${EXT_BY_MIME[file.type]}`;
          const { error } = await supabase.storage.from(DOCS_BUCKET).upload(path, file, {
            contentType: file.type, upsert: false, cacheControl: '3600',
          });
          if (error) throw error;
          uploaded.current[doc] = { file, path };
          paths[doc] = path;
        }
        done += 1;
        setPhase({ name: 'uploading', done });
      }));
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw Object.assign(new Error('upload failed'), { stage: 'upload', cause: failed.reason });

      setPhase({ name: 'saving', done: DOCS.length });
      const phone = normalizePhone(values.phone);
      // No .select() here: the anon role may INSERT but never SELECT pilgrims.
      const { error } = await supabase.from('pilgrims').insert({
        batch_id: batch.id,
        package_id: pkg.id,
        full_name: values.fullName.trim().replace(/\s+/g, ' '),
        phone,
        passport_number: normalizePassport(values.passportNumber),
        passport_expiry: values.passportExpiry,
        payment_method: values.paymentMethod,
        declared_deposit: Number(values.deposit),
        passport_url: paths.passport,
        photo_url: paths.photo,
        receipt_url: paths.receipt,
      });
      if (error) throw error;

      uploaded.current = {};
      setSuccess({ phone });
      setValues(EMPTY);
      setFiles({ passport: null, photo: null, receipt: null });
      setTouched({});
      setAttempted(false);
      onSubmitted();
    } catch (err) {
      setSubmitError(mapSubmitError(err));
      if (err?.code === 'P0001' || err?.code === '23505') onSubmitted(); // refresh seat counts
    } finally {
      setPhase({ name: 'idle', done: 0 });
    }
  }

  const inputProps = (k, extra = {}) => ({
    id: `f-${k}`, value: values[k], onChange: set(k), onBlur: blur(k),
    'aria-invalid': show(k) ? 'true' : undefined, className: 'field-input', disabled: busy, ...extra,
  });

  if (success) {
    return (
      <section id="register" className="mx-auto max-w-3xl px-4 py-16">
        <div role="status" className="rounded-2xl bg-white p-8 text-center ring-1 ring-pine-100">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" aria-hidden="true" />
          <h2 className="mt-4 font-display text-3xl">{t('ok.title')}</h2>
          <p className="mx-auto mt-3 max-w-md text-stone-700">{t('ok.body')}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button type="button" className="btn btn-pine" onClick={() => onTrack(success.phone)}>{t('ok.track')}</button>
            <button type="button" className="btn border border-stone-300 hover:bg-stone-100" onClick={() => setSuccess(null)}>{t('ok.another')}</button>
          </div>
        </div>
      </section>
    );
  }

  const balance = pkg ? Math.max(Number(pkg.price_etb) - (Number(values.deposit) || 0), 0) : 0;

  return (
    <section id="register" className="mx-auto max-w-3xl px-4 py-16">
      <h2 className="font-display text-3xl sm:text-4xl">{t('form.title')}</h2>
      <p className="mt-2 text-stone-600">{t('form.sub')}</p>

      <form onSubmit={handleSubmit} noValidate className="mt-8 rounded-2xl bg-white p-6 ring-1 ring-stone-200 sm:p-8">
        <Group title={t('form.trip')}>
          <Field label={t('f.batch')} htmlFor="f-batch" error={show('batch')}>
            <select id="f-batch" className="field-input" value={selection.batchId} onChange={chooseBatch} onBlur={blur('batch')}
              aria-invalid={show('batch') ? 'true' : undefined} disabled={busy}>
              <option value="">{t('f.batch.placeholder')}</option>
              {batches.map((b) => {
                const left = seatsLeft(b);
                return (
                  <option key={b.id} value={b.id} disabled={left <= 0}>
                    {t('f.batch.option', { name: b.name, date: fmtDate(b.departure_date, lang), seats: left <= 0 ? t('seats.soldOut') : t('seats.available', { n: left }) })}
                  </option>
                );
              })}
            </select>
          </Field>
          <Field label={t('f.package')} htmlFor="f-package" error={show('pkg')}>
            <select id="f-package" className="field-input" value={selection.packageId} disabled={!batch || busy}
              onChange={(e) => onSelect({ batchId: selection.batchId, packageId: e.target.value })} onBlur={blur('pkg')}
              aria-invalid={show('pkg') ? 'true' : undefined}>
              <option value="">{batch ? t('f.package.placeholder') : t('f.package.first')}</option>
              {batchPackages.map((p) => (
                <option key={p.id} value={p.id}>{t(`tier.${p.tier_name}`)}: {formatETB(p.price_etb)} {t('common.etb')}</option>
              ))}
            </select>
          </Field>
        </Group>

        <Group title={t('form.personal')}>
          <div className="sm:col-span-2">
            <Field label={t('f.fullName')} htmlFor="f-fullName" error={show('fullName')}>
              <input {...inputProps('fullName', { autoComplete: 'name', maxLength: 120 })} />
            </Field>
          </div>
          <Field label={t('f.phone')} htmlFor="f-phone" hint={t('f.phone.hint')} error={show('phone')}>
            <input {...inputProps('phone', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' })} />
          </Field>
          <Field label={t('f.passportNumber')} htmlFor="f-passportNumber" error={show('passportNumber')}>
            <input {...inputProps('passportNumber', { autoComplete: 'off', maxLength: 20, className: 'field-input uppercase' })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label={t('f.passportExpiry')} htmlFor="f-passportExpiry" hint={t('f.passportExpiry.hint')} error={show('passportExpiry')}>
              <input {...inputProps('passportExpiry', { type: 'date', className: 'field-input sm:max-w-xs' })} />
            </Field>
          </div>
          {check && !check.ok && <PassportWarning check={check} batch={batch} expiry={values.passportExpiry} lang={lang} />}
          {check?.ok && (
            <p className="flex items-center gap-2 text-sm font-medium text-emerald-800 sm:col-span-2">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              {t('pp.ok', { months: months(lang, check.months) })}
            </p>
          )}
        </Group>

        <Group title={t('form.payment')}>
          <Field label={t('f.method')} htmlFor="f-paymentMethod" error={show('paymentMethod')}>
            <select {...inputProps('paymentMethod')}>
              <option value="">{t('f.method.placeholder')}</option>
              {METHODS.map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}
            </select>
          </Field>
          <Field label={t('f.deposit')} htmlFor="f-deposit" hint={t('f.deposit.hint')} error={show('deposit')}>
            <input {...inputProps('deposit', { type: 'number', inputMode: 'numeric', min: 1, step: 1 })} />
          </Field>
          {pkg && (
            <dl className="grid grid-cols-3 gap-3 rounded-xl bg-pine-50 p-4 text-sm sm:col-span-2">
              {[['sum.price', pkg.price_etb], ['sum.deposit', Number(values.deposit) || 0], ['sum.balance', balance]].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-stone-600">{t(k)}</dt>
                  <dd className="font-display text-xl text-pine-900">{formatETB(v)} <span className="font-sans text-sm">{t('common.etb')}</span></dd>
                </div>
              ))}
            </dl>
          )}
        </Group>

        <Group title={t('form.docs')}>
          <div className="sm:col-span-2 grid gap-5 sm:grid-cols-1">
            {DOCS.map((d) => (
              <FileField key={d} label={t(`f.file.${d}`)} imageOnly={d === 'photo'} file={files[d]} error={show(d)}
                onChange={(f) => { setFiles((x) => ({ ...x, [d]: f })); setTouched((x) => ({ ...x, [d]: true })); }} />
            ))}
          </div>
        </Group>

        {submitError && (
          <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p>{t(submitError)}</p>
          </div>
        )}
        {attempted && Object.keys(errors).length > 0 && !blocked && <p className="mb-4 font-medium text-red-700">{t('submit.fix')}</p>}

        <button type="submit" className="btn btn-pine w-full py-3.5 text-lg" disabled={busy || blocked}>
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {phase.name === 'uploading' ? t('submit.uploading', { done: phase.done, total: DOCS.length })
            : phase.name === 'saving' ? t('submit.saving') : t('submit.button')}
        </button>
        {blocked && <p className="mt-3 text-center text-sm font-medium text-red-700">{t('submit.blocked')}</p>}
      </form>
    </section>
  );
}
