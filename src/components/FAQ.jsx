import { useState } from 'react'
import { ChevronDown, HelpCircle } from 'lucide-react'
import { useLang } from '../i18n/LanguageContext.jsx'

export default function FAQ() {
  const { t } = useLang()
  const [openIdx, setOpenIdx] = useState(0)

  const items = [1, 2, 3, 4].map((i) => ({
    q: t(`faq.${i}.q`),
    a: t(`faq.${i}.a`),
  }))

  return (
    <section id="faq" className="border-t border-stone-200 bg-white py-16">
      <div className="mx-auto max-w-3xl px-4">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-pine-50 px-3 py-1 text-xs font-semibold text-pine-900">
            <HelpCircle className="h-4 w-4 text-gold-500" />
            FAQ
          </span>
          <h2 className="mt-3 font-display text-3xl text-pine-950 sm:text-4xl">
            {t('faq.title')}
          </h2>
          <p className="mt-2 text-stone-600">{t('faq.sub')}</p>
        </div>

        <div className="mt-8 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-paper">
          {items.map((item, idx) => {
            const isOpen = openIdx === idx
            return (
              <div key={idx} className="p-5">
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 text-left font-display text-lg text-pine-950"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-pine-800 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 leading-relaxed text-stone-700">
                    {item.a}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
