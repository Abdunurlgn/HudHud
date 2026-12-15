import { Award, Quote, ShieldCheck, Star } from 'lucide-react'
import { useLang } from '../i18n/LanguageContext.jsx'

export default function AboutAndTestimonials() {
  const { t } = useLang()

  const stats = [
    { val: t('about.stat1.val'), label: t('about.stat1.label') },
    { val: t('about.stat2.val'), label: t('about.stat2.label') },
    { val: t('about.stat3.val'), label: t('about.stat3.label') },
  ]

  const reviews = [1, 2, 3].map((i) => ({
    quote: t(`testi.${i}.quote`),
    name: t(`testi.${i}.name`),
    role: t(`testi.${i}.role`),
  }))

  return (
    <>
      {/* ABOUT US SECTION */}
      <section id="about" className="border-t border-stone-200 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-pine-50 px-3.5 py-1 text-sm font-semibold text-pine-900 ring-1 ring-pine-100">
                <ShieldCheck className="h-4 w-4 text-gold-500" />
                {t('about.badge')}
              </span>
              <h2 className="mt-4 font-display text-3xl leading-snug text-pine-950 sm:text-4xl">
                {t('about.title')}
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-stone-700">
                {t('about.body')}
              </p>

              <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-stone-200 pt-6">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt className="font-display text-3xl text-pine-900 sm:text-4xl">
                      {s.val}
                    </dt>
                    <dd className="mt-1 text-sm text-stone-600">{s.label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="relative">
              <img
                src="/hero.jpg"
                alt="Makkah"
                className="aspect-[4/3] w-full rounded-2xl object-cover shadow-lg"
              />
              <div className="mt-4 flex items-center gap-3 rounded-xl bg-pine-900 p-4 text-white sm:absolute sm:-bottom-5 sm:-left-5 sm:mt-0 sm:max-w-xs sm:shadow-xl">
                <Award className="h-8 w-8 shrink-0 text-gold-300" />
                <p className="text-sm font-medium leading-snug">
                  {t('footer.license')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS SECTION */}
      <section className="bg-sand-100 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="text-center">
            <h2 className="font-display text-3xl text-pine-950 sm:text-4xl">
              {t('testi.title')}
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-stone-600">
              {t('testi.sub')}
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {reviews.map((r) => (
              <article
                key={r.name}
                className="flex flex-col justify-between rounded-2xl bg-white p-6 ring-1 ring-stone-200"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-1 text-gold-500">
                      {[...Array(5)].map((_, idx) => (
                        <Star key={idx} className="h-4 w-4 fill-current" />
                      ))}
                    </div>
                    <Quote className="h-6 w-6 text-pine-100" />
                  </div>
                  <p className="mt-4 leading-relaxed text-stone-700">
                    “{r.quote}”
                  </p>
                </div>

                <footer className="mt-6 border-t border-stone-100 pt-4">
                  <p className="font-bold text-pine-950">{r.name}</p>
                  <p className="text-sm text-stone-500">{r.role}</p>
                </footer>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
