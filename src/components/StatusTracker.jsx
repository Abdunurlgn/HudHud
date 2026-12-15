import { useCallback, useEffect, useState } from 'react';
import { Check, FileCheck2, FileClock, Loader2, Plane, Search, Stamp, XCircle, SearchX } from 'lucide-react';
import { useLang } from '../i18n/LanguageContext.jsx';
import { supabase } from '../lib/supabase.js';

const STEPS = [
  { key: 'Docs Pending', icon: FileClock },
  { key: 'Docs Verified', icon: FileCheck2 },
  { key: 'Visa Issued', icon: Stamp },
  { key: 'Ticket Booked', icon: Plane },
];

const PAY_TONE = {
  Pending: 'bg-stone-200 text-stone-800',
  Partial: 'bg-amber-100 text-amber-900',
  Verified: 'bg-emerald-100 text-emerald-900',
  Rejected: 'bg-red-100 text-red-900',
};

function Progress({ status }) {
  const { t } = useLang();
  const rejected = status === 'Rejected';
  const current = STEPS.findIndex((s) => s.key === status);
  const finished = current === STEPS.length - 1;
  return (
    <ol className="flex flex-col md:flex-row" aria-label={t('track.title')}>
      {STEPS.map((s, i) => {
        const done = !rejected && (i < current || (finished && i === current));
        const active = !rejected && i === current && !finished;
        const Icon = s.icon;
        return (
          <li key={s.key} aria-current={active ? 'step' : undefined} className="relative flex gap-4 pb-7 last:pb-0 md:flex-1 md:flex-col md:items-center md:gap-3 md:pb-0">
            {i < STEPS.length - 1 && (
              <span aria-hidden="true" className={`absolute left-[19px] top-10 h-full w-0.5 md:left-1/2 md:top-[19px] md:h-0.5 md:w-full ${done && i < current ? 'bg-emerald-600' : 'bg-stone-300'}`} />
            )}
            <span
              className={`relative z-10 grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                done ? 'bg-emerald-600 text-white' : active ? 'bg-gold-500 text-pine-950 ring-4 ring-gold-300/50' : 'bg-stone-200 text-stone-500'
              }`}
            >
              {done ? <Check className="h-5 w-5" aria-hidden="true" /> : <Icon className="h-5 w-5" aria-hidden="true" />}
            </span>
            <span className={`pt-2 md:pt-0 md:text-center ${active ? 'font-bold text-ink' : done ? 'font-medium text-ink' : 'text-stone-500'}`}>
              {t(`app.${s.key}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ResultCard({ row }) {
  const { t } = useLang();
  const appRejected = row.application_status === 'Rejected';
  const payRejected = row.payment_status === 'Rejected';
  return (
    <article className="rounded-2xl bg-white p-6 ring-1 ring-stone-200 sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl">{row.full_name}</h3>
          <p className="text-stone-600">{t('track.batch')}: {row.batch_name}</p>
        </div>
        <p className="flex items-center gap-2 text-sm text-stone-600">
          {t('track.payment')}
          <span className={`rounded-full px-3 py-1 font-semibold ${PAY_TONE[row.payment_status] ?? PAY_TONE.Pending}`}>{t(`pay.${row.payment_status}`)}</span>
        </p>
      </header>

      <div className="mt-8"><Progress status={row.application_status} /></div>

      {(appRejected || payRejected) && (
        <div role="alert" className="mt-8 rounded-xl border-2 border-red-600 bg-red-50 p-5 text-red-950">
          <p className="flex items-center gap-2 text-lg font-bold">
            <XCircle className="h-6 w-6 shrink-0 text-red-600" aria-hidden="true" />
            {t(appRejected ? 'track.rejected.title' : 'track.payRejected.title')}
          </p>
          <p className="mt-3 text-sm font-semibold text-red-800">{t('track.reason')}</p>
          <p className="mt-1 whitespace-pre-line text-lg">{row.rejection_reason}</p>
          <p className="mt-3 text-sm">{t('track.fix')}</p>
        </div>
      )}

      {row.application_status === 'Ticket Booked' && (
        <p className="mt-8 rounded-xl bg-emerald-50 p-4 font-medium text-emerald-900">{t('track.done')}</p>
      )}
    </article>
  );
}

export default function StatusTracker({ prefill }) {
  const { t } = useLang();
  const [query, setQuery] = useState('');
  const [state, setState] = useState({ phase: 'idle', rows: [], error: '' });

  const run = useCallback(async (raw) => {
    const q = raw.trim();
    if (q.length < 6) return setState({ phase: 'idle', rows: [], error: 'track.short' });
    setState({ phase: 'loading', rows: [], error: '' });
    const { data, error } = await supabase.rpc('check_pilgrim_status', { search_query: q });
    if (error) {
      const msg = (error.message ?? '').toLowerCase();
      const key = msg.includes('too many') ? 'err.throttle' : msg.includes('fetch') || msg.includes('network') ? 'err.network' : 'err.generic';
      return setState({ phase: 'idle', rows: [], error: key });
    }
    setState({ phase: 'done', rows: data ?? [], error: '' });
  }, []);

  // Jump here from the success screen: fill the box and search straight away.
  useEffect(() => {
    if (prefill?.nonce) {
      setQuery(prefill.query);
      run(prefill.query);
    }
  }, [prefill, run]);

  return (
    <section id="track" className="bg-pine-50 py-16">
      <div className="mx-auto max-w-3xl px-4">
        <h2 className="font-display text-3xl sm:text-4xl">{t('track.title')}</h2>
        <p className="mt-2 text-stone-700">{t('track.sub')}</p>

        <form className="mt-8 flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); run(query); }}>
          <div className="flex-1">
            <label htmlFor="track-q" className="sr-only">{t('track.label')}</label>
            <input
              id="track-q" className="field-input py-3" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={t('track.label')} autoComplete="off" maxLength={32}
              aria-invalid={state.error ? 'true' : undefined}
            />
          </div>
          <button type="submit" className="btn btn-pine py-3" disabled={state.phase === 'loading'}>
            {state.phase === 'loading' ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Search className="h-5 w-5" aria-hidden="true" />}
            {state.phase === 'loading' ? t('track.checking') : t('track.button')}
          </button>
        </form>
        {state.error && <p role="alert" className="mt-3 font-medium text-red-700">{t(state.error)}</p>}

        <div className="mt-8 space-y-5" aria-live="polite">
          {state.phase === 'done' && state.rows.length === 0 && (
            <div className="rounded-2xl bg-white p-6 text-center ring-1 ring-stone-200">
              <SearchX className="mx-auto h-10 w-10 text-stone-500" aria-hidden="true" />
              <p className="mt-3 font-display text-xl">{t('track.none.title')}</p>
              <p className="mt-1 text-stone-600">{t('track.none.body')}</p>
            </div>
          )}
          {state.rows.length > 1 && <p className="font-medium">{t('track.many', { n: state.rows.length })}</p>}
          {state.rows.map((row, i) => <ResultCard key={`${row.full_name}-${i}`} row={row} />)}
        </div>
      </div>
    </section>
  );
}
