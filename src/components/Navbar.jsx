import { MapPin, MessageCircle, MoonStar, Phone } from 'lucide-react'
import { useLang } from '../i18n/LanguageContext.jsx'

function LangToggle() {
  const { lang, setLang, t } = useLang()
  const opt = (code, label) => (
    <button
      type="button"
      onClick={() => setLang(code)}
      aria-pressed={lang === code}
      className={`min-w-11 rounded-full px-3 py-1 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 ${
        lang === code
          ? 'bg-gold-500 text-pine-950'
          : 'text-pine-100 hover:bg-white/10'
      }`}
    >
      {label}
    </button>
  )
  return (
    <div
      role="group"
      aria-label={t('nav.language')}
      className="flex rounded-full border border-white/25 bg-pine-950/60 p-0.5"
    >
      {opt('am', 'አማ')}
      {opt('en', 'EN')}
    </div>
  )
}

export default function Navbar() {
  const { t } = useLang()
  const links = [
    ['#about', 'nav.about'],
    ['#packages', 'nav.packages'],
    ['#register', 'nav.register'],
    ['#track', 'nav.track'],
  ]
  const linkCls =
    'whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-pine-100 hover:bg-white/10 hover:text-white'

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-pine-900/95 backdrop-blur">
      {/* Top Contact Bar */}
      <div className="border-b border-white/10 bg-pine-950 px-4 py-1.5 text-xs text-pine-100/90">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <a
              href="tel:+251952298829"
              className="inline-flex items-center gap-1.5 hover:text-gold-300"
            >
              <Phone className="h-3.5 w-3.5 text-gold-300" />
              <span>{t('footer.phone')}</span>
            </a>
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <MapPin className="h-3.5 w-3.5 text-gold-300" />
              <span>{t('footer.address')}</span>
            </span>
          </div>
          <a
            href="https://wa.me"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-gold-300 hover:underline"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>{t('top.whatsapp')}</span>
          </a>
        </div>
      </div>

      {/* Main Navigation */}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
        <a href="#top" className="flex items-center gap-2 text-white">
          <img
            src="/hudhud.jpg"
            alt={t('nav.brand')}
            className="h-12 w-12 rounded-full  p-1 object-cover"
          />

          <span className="font-display text-xl">{t('nav.brand')}</span>
        </a>
        <nav className="hidden items-center gap-1 sm:flex" aria-label="Main">
          {links.map(([href, key]) => (
            <a key={href} href={href} className={linkCls}>
              {t(key)}
            </a>
          ))}
        </nav>
        <LangToggle />
      </div>
      <nav
        className="flex gap-1 overflow-x-auto border-t border-white/10 px-3 py-1 sm:hidden"
        aria-label="Main"
      >
        {links.map(([href, key]) => (
          <a key={href} href={href} className={linkCls}>
            {t(key)}
          </a>
        ))}
      </nav>
    </header>
  )
}
