import { useState } from 'react'
import { ShieldCheck, Radio, Languages } from 'lucide-react'
import { useLang } from './i18n/LanguageContext.jsx'
import { isConfigured } from './lib/supabase.js'
import { useCatalog } from './lib/useCatalog.js'
import Navbar from './components/Navbar.jsx'
import AboutAndTestimonials from './components/AboutAndTestimonials.jsx'
import Packages from './components/Packages.jsx'
import BookingForm from './components/BookingForm.jsx'
import StatusTracker from './components/StatusTracker.jsx'
import FAQ from './components/FAQ.jsx'
import Footer from './components/Footer.jsx'
import Reveal from './components/Reveal.jsx'
const scrollTo = (id) =>
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })

export default function App() {
  const { t } = useLang()
  const catalog = useCatalog()
  const [selection, setSelection] = useState({ batchId: '', packageId: '' })
  const [prefill, setPrefill] = useState(null)

  const book = (batchId, packageId) => {
    setSelection({ batchId, packageId })
    setTimeout(() => scrollTo('register'), 50)
  }
  const track = (query) => {
    setPrefill({ query, nonce: Date.now() })
    setTimeout(() => scrollTo('track'), 50)
  }

  return (
    <div id="top">
      <Navbar />
      {!isConfigured && (
        <p
          role="alert"
          className="bg-red-700 px-4 py-2 text-center text-sm font-medium text-white"
        >
          {t('cfg.missing')}
        </p>
      )}

      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden bg-pine-950 text-white">
        <div
          aria-hidden="true"
          className="animate-hero-bg absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `linear-gradient(to right, rgba(7, 34, 27, 0.88), rgba(14, 59, 48, 0.72)), url('/hero.jpg')`,
          }}
        />
        <div className="animate-hero-text relative z-10 mx-auto max-w-6xl px-4 py-20 sm:py-28">
          <h1 className="font-display max-w-3xl text-4xl leading-tight sm:text-6xl">
            {t('hero.title')}
          </h1>
          <p className="mt-5 max-w-xl text-lg text-pine-100">{t('hero.sub')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="#packages"
              className="btn btn-gold transition-transform hover:scale-105"
            >
              {t('hero.cta.packages')}
            </a>
            <a
              href="#track"
              className="btn btn-ghost transition-transform hover:scale-105"
            >
              {t('hero.cta.track')}
            </a>
          </div>
          <ul className="mt-12 grid gap-3 text-pine-100 sm:grid-cols-3">
            {[
              [Radio, 'hero.fact1'],
              [ShieldCheck, 'hero.fact2'],
              [Languages, 'hero.fact3'],
            ].map(([Icon, key]) => (
              <li key={key} className="flex items-center gap-2.5">
                <Icon
                  className="h-5 w-5 shrink-0 text-gold-300"
                  aria-hidden="true"
                />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <main>
        {/* 2. PACKAGES & LIVE QUOTA */}
        <Packages catalog={catalog} onBook={book} />
        <Reveal>
          {/* 3. ABOUT US & TESTIMONIALS (TRUST BUILDING BEFORE FORM) */}
          <AboutAndTestimonials />

          {/* 4. BOOKING & DOCUMENT UPLOAD */}
          <BookingForm
            catalog={catalog}
            selection={selection}
            onSelect={setSelection}
            onSubmitted={() => catalog.reload(true)}
            onTrack={track}
          />

          {/* 5. PILGRIM STATUS TRACKER */}
          <StatusTracker prefill={prefill} />

          {/* 6. FREQUENTLY ASKED QUESTIONS */}
          <FAQ />
        </Reveal>
      </main>

      {/* 7. FOOTER */}
      <Footer />
    </div>
  )
}
