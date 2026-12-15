import { Clock, MapPin, MoonStar, Phone, ShieldCheck } from 'lucide-react'
import { useLang } from '../i18n/LanguageContext.jsx'

export default function Footer() {
  const { t } = useLang()

  return (
    <footer className="bg-pine-950 text-pine-100">
      <div className="mx-auto max-w-6xl px-4 py-14">
        <div className="grid gap-10 md:grid-cols-3">
          {/* Column 1: Brand & Trust */}
          <div>
            <a href="#top" className="flex items-center gap-2 text-white">
              <img
                src="/hudhud.jpg"
                alt={t('nav.brand')}
                className="h-12 w-12 rounded-full  p-1 object-cover"
              />
              <span className="font-display text-2xl">{t('nav.brand')}</span>
            </a>
            <p className="mt-3 text-sm leading-relaxed text-pine-100/80">
              {t('footer.desc')}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-xs text-gold-300 ring-1 ring-white/10">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{t('footer.license')}</span>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <h3 className="font-display text-lg text-white">
              {t('footer.quickLinks')}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a href="#packages" className="hover:text-gold-300">
                  {t('nav.packages')}
                </a>
              </li>
              <li>
                <a href="#register" className="hover:text-gold-300">
                  {t('nav.register')}
                </a>
              </li>
              <li>
                <a href="#track" className="hover:text-gold-300">
                  {t('nav.track')}
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-gold-300">
                  {t('nav.about')}
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Office & Contact */}
          <div>
            <h3 className="font-display text-lg text-white">
              {t('footer.contact')}
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-pine-100/85">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold-300" />
                <span>{t('footer.address')}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-gold-300" />
                <a href="tel:+251900000000" className="hover:text-gold-300">
                  {t('footer.phone')}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-gold-300" />
                <span>{t('footer.hours')}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-6 text-xs text-pine-100/60 sm:flex-row">
          <p>{t('footer.rights', { year: new Date().getFullYear() })}</p>
          <p>{t('footer.privacy')}</p>
        </div>
      </div>
    </footer>
  )
}
