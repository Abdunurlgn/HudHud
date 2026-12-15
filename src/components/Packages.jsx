import { useEffect, useMemo, useState } from 'react'
import {
  Box,
  Check,
  Crown,
  Flame,
  Star,
  Wallet,
  AlertCircle,
  RefreshCw,
} from 'lucide-react'
import { useLang } from '../i18n/LanguageContext.jsx'
import { fmtDate, formatETB, seatsLeft } from '../lib/utils.js'

const TIERS = ['VIP', 'Standard', 'Economy']
const URGENT_AT = 10 // show the red "only N left" badge at or below this many seats

const TONE = {
  VIP: {
    icon: Crown,
    card: 'bg-pine-900 text-white ring-2 ring-gold-500 lg:-mt-3 lg:pb-3',
    muted: 'text-pine-100/80',
    line: 'bg-white/25',
    dot: 'bg-gold-300 ring-pine-900',
    btn: 'btn btn-gold w-full',
    check: 'text-gold-300',
    name: 'text-gold-300',
  },
  Standard: {
    icon: Star,
    card: 'bg-white text-ink ring-1 ring-pine-100',
    muted: 'text-stone-600',
    line: 'bg-pine-100',
    dot: 'bg-pine-800 ring-white',
    btn: 'btn btn-pine w-full',
    check: 'text-pine-800',
    name: 'text-pine-900',
  },
  Economy: {
    icon: Wallet,
    card: 'bg-sand-100 text-ink ring-1 ring-stone-300/70',
    muted: 'text-stone-600',
    line: 'bg-stone-300',
    dot: 'bg-stone-700 ring-sand-100',
    btn: 'btn btn-pine w-full',
    check: 'text-pine-800',
    name: 'text-pine-900',
  },
}

const TIER_IMAGE = {
  VIP: '/kaba.jpg',
  Standard: '/kaba2.jpg',
  Economy: '/kaba3.jpg',
}

export function SeatBadge({ left }) {
  const { t } = useLang()
  if (left <= 0) {
    return (
      <span className="inline-flex rounded-full bg-stone-300 px-3 py-1 text-sm font-semibold text-stone-700">
        {t('seats.soldOut')}
      </span>
    )
  }
  if (left <= URGENT_AT) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full animate-pulse bg-red-600 px-3 py-1 text-sm font-bold text-white">
        <Flame className="h-4 w-4" aria-hidden="true" />
        {left === 1 ? t('seats.left.one') : t('seats.left', { n: left })}
      </span>
    )
  }
  return (
    <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-900">
      {t('seats.available', { n: left })}
    </span>
  )
}

// The memorable bit: every card draws its hotel on one shared scale, so the
// three tiers can be compared by eye as well as by number.
function HaramRuler({ meters, scaleMax, tone }) {
  const { t } = useLang()
  const pos = Math.min(Math.max((meters / scaleMax) * 100, 5), 95)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className={`text-sm ${tone.muted}`}>{t('pk.distance')}</span>
        <span className="font-display text-3xl">
          {t('unit.meters', { n: formatETB(meters) })}
        </span>
      </div>
      <div className="relative mt-3 h-9">
        <Box
          className={`absolute left-0 top-0 h-5 w-5 ${tone.name}`}
          aria-hidden="true"
        />
        <div className={`absolute left-3 right-0 top-2.5 h-0.5 ${tone.line}`} />
        <span
          className={`absolute top-1.5 h-3.5 w-3.5 -translate-x-1/2 rounded-full ring-4 ${tone.dot}`}
          style={{ left: `${pos}%` }}
        />
        <span className={`absolute bottom-0 left-0 text-xs ${tone.muted}`}>
          {t('pk.haram')}
        </span>
        <span className={`absolute bottom-0 right-0 text-xs ${tone.muted}`}>
          {t('unit.meters', { n: formatETB(scaleMax) })}
        </span>
      </div>
    </div>
  )
}

function PackageCard({ pkg, left, scaleMax, onBook }) {
  const { t } = useLang()
  const tone = TONE[pkg.tier_name] ?? TONE.Standard
  const Icon = tone.icon
  return (
    <article
      className={`card-hover flex flex-col gap-5 overflow-hidden rounded-2xl p-6 ${tone.card}`}
    >
      <img
        src={TIER_IMAGE[pkg.tier_name] ?? TIER_IMAGE.Standard}
        alt={pkg.tier_name}
        className="-mx-6 -mt-6 mb-1 aspect-[16/10] w-[calc(100%+3rem)] max-w-none rounded-t-2xl object-cover object-center"
      />

      <header className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Icon className={`h-6 w-6 ${tone.name}`} aria-hidden="true" />
          <h3 className={`font-display text-2xl ${tone.name}`}>
            {t(`tier.${pkg.tier_name}`)}
          </h3>
        </div>
        <SeatBadge left={left} />
      </header>

      <p>
        <span className={`block text-sm ${tone.muted}`}>{t('pk.price')}</span>
        <span className="font-display text-4xl">
          {formatETB(pkg.price_etb)}
        </span>
        <span className="ml-1.5 text-lg font-semibold">{t('common.etb')}</span>
      </p>

      <HaramRuler
        meters={pkg.distance_to_haram_meters}
        scaleMax={scaleMax}
        tone={tone}
      />

      {pkg.features?.length > 0 && (
        <div>
          <p className={`mb-2 text-sm ${tone.muted}`}>{t('pk.includes')}</p>
          <ul className="space-y-1.5">
            {pkg.features.map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check
                  className={`mt-1 h-4 w-4 shrink-0 ${tone.check}`}
                  aria-hidden="true"
                />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        className={`${tone.btn} mt-auto`}
        disabled={left <= 0}
        onClick={() => onBook(pkg)}
      >
        {left <= 0 ? t('pk.soldOut') : t('pk.book')}
      </button>
    </article>
  )
}

export default function Packages({ catalog, onBook }) {
  const { t, lang } = useLang()
  const { batches, packages, loading, error, reload } = catalog
  const [batchId, setBatchId] = useState('')

  useEffect(() => {
    if (batches.length && !batches.some((b) => b.id === batchId)) {
      setBatchId((batches.find((b) => seatsLeft(b) > 0) ?? batches[0]).id)
    }
  }, [batches, batchId])

  const batch = batches.find((b) => b.id === batchId)
  const left = seatsLeft(batch)
  const list = useMemo(
    () =>
      packages
        .filter((p) => p.batch_id === batchId)
        .sort(
          (a, b) => TIERS.indexOf(a.tier_name) - TIERS.indexOf(b.tier_name),
        ),
    [packages, batchId],
  )
  const scaleMax = useMemo(() => {
    const max = Math.max(500, ...list.map((p) => p.distance_to_haram_meters))
    return Math.ceil((max * 1.15) / 100) * 100
  }, [list])

  return (
    <section id="packages" className="mx-auto max-w-6xl px-4 py-16">
      <h2 className="font-display text-3xl sm:text-4xl">{t('pk.title')}</h2>
      <p className="mt-2 max-w-xl text-stone-600">{t('pk.sub')}</p>

      {loading && <p className="mt-10 text-stone-600">{t('common.loading')}</p>}

      {error && (
        <div
          role="alert"
          className="mt-10 flex flex-wrap items-center gap-4 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="flex-1">{t('pk.loadError')}</span>
          <button
            type="button"
            className="btn btn-pine"
            onClick={() => reload()}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {t('common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && batches.length === 0 && (
        <p className="mt-10 rounded-xl bg-white p-6 text-stone-700 ring-1 ring-stone-200">
          {t('pk.noBatches')}
        </p>
      )}

      {batches.length > 0 && (
        <>
          <div
            className="mt-8 flex flex-wrap gap-3"
            role="group"
            aria-label={t('pk.batch')}
          >
            {batches.map((b) => {
              const active = b.id === batchId
              const pct = Math.min(
                100,
                Math.round((b.booked_seats / b.total_seats) * 100),
              )
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBatchId(b.id)}
                  className={`min-w-56 rounded-xl px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 ${
                    active
                      ? 'bg-pine-900 text-white'
                      : 'bg-white ring-1 ring-stone-300 hover:ring-pine-800'
                  }`}
                >
                  <span className="block font-semibold">{b.name}</span>
                  <span
                    className={`block text-sm ${active ? 'text-pine-100' : 'text-stone-600'}`}
                  >
                    {t('pk.departure', {
                      date: fmtDate(b.departure_date, lang),
                    })}
                  </span>
                  <span
                    className={`mt-2 block h-1.5 overflow-hidden rounded-full ${active ? 'bg-white/20' : 'bg-stone-200'}`}
                  >
                    <span
                      className={`block h-full rounded-full ${active ? 'bg-gold-300' : 'bg-pine-800'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span
                    className={`mt-1 block text-xs ${active ? 'text-pine-100' : 'text-stone-600'}`}
                  >
                    {t('pk.seatsBooked', {
                      booked: b.booked_seats,
                      total: b.total_seats,
                    })}
                  </span>
                </button>
              )
            })}
          </div>

          {list.length === 0 ? (
            <p className="mt-8 rounded-xl bg-white p-6 text-stone-700 ring-1 ring-stone-200">
              {t('pk.noPackages')}
            </p>
          ) : (
            <div className="mt-10 grid items-start gap-6 lg:grid-cols-3">
              {list.map((p) => (
                <PackageCard
                  key={p.id}
                  pkg={p}
                  left={left}
                  scaleMax={scaleMax}
                  onBook={(pkg) => onBook(batchId, pkg.id)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
