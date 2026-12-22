import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { getWebPrayer } from "@/lib/prayer-web.functions";
import { WEB_PRAYER_REGIONS } from "@/lib/prayer/web-regions";
import { normalizePrayerOptions, prayerRegionSearchScore } from "@/lib/prayer/web-options";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarDays,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Clock3,
  CloudSun,
  Languages,
  MapPin,
  MessageCircle,
  MoonStar,
  ShieldCheck,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { getLanding } from "@/lib/landing.functions";
import skyHero from "@/assets/sky-hero.jpg.asset.json";

const landingQuery = queryOptions({
  queryKey: ["landing", "namoz-vaqti-pro"],
  queryFn: () => getLanding(),
  staleTime: 5 * 60_000,
});

const webPrayerQuery = (options: ReturnType<typeof normalizePrayerOptions>) => queryOptions({
  queryKey: ["website-prayer", options.region, options.period],
  queryFn: () => getWebPrayer({ data: options }),
  staleTime: 60_000,
});

export const Route = createFileRoute("/")({
  validateSearch: z.object({ region: z.string().optional(), period: z.string().optional() }),
  loaderDeps: ({ search }) => normalizePrayerOptions(search.region, search.period),
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(landingQuery),
      context.queryClient.ensureQueryData(webPrayerQuery(deps)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Namoz Vaqti Pro — Har namoz, o‘z vaqtida" },
      {
        name: "description",
        content:
          "O‘zbekiston hududlari uchun namoz-vaqti.uz ma’lumotlariga asoslangan namoz jadvallari, individual eslatmalar va aniq ob-havo Telegram botda.",
      },
      { property: "og:title", content: "Namoz Vaqti Pro — Har namoz, o‘z vaqtida" },
      {
        property: "og:description",
        content: "Bugungi, haftalik va oylik namoz vaqtlari. Har bir namoz uchun alohida eslatma. Ob-havo ham bir joyda.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const prayerRows = [
  { key: "bomdod", name: "Bomdod", icon: "🌙" },
  { key: "quyosh", name: "Quyosh", icon: "🌅" },
  { key: "peshin", name: "Peshin", icon: "☀️" },
  { key: "asr", name: "Asr", icon: "🌤" },
  { key: "shom", name: "Shom", icon: "🌇" },
  { key: "xufton", name: "Xufton", icon: "🌙" },
] as const;

function Brand() {
  return (
    <a href="#top" className="group inline-flex items-center gap-3" aria-label="Namoz Vaqti Pro bosh sahifa">
      <span className="grid size-11 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/15 transition-transform group-hover:-rotate-3">
        <MoonStar className="size-5" strokeWidth={1.8} />
      </span>
      <span className="leading-none">
        <span className="block text-[15px] font-extrabold tracking-tight">Namoz Vaqti</span>
        <span className="mt-1 block text-[10px] font-bold tracking-[0.28em] text-primary">PRO</span>
      </span>
    </a>
  );
}

function Index() {
  const { data } = useSuspenseQuery(landingQuery);
  const botUrl = `https://t.me/${data.username}`;
  const search = Route.useSearch();
  const options = normalizePrayerOptions(search.region, search.period);
  const navigate = Route.useNavigate();
  const { data: schedule, refetch, isFetching } = useSuspenseQuery(webPrayerQuery(options));
  const isNavigating = useRouterState({ select: (state) => state.status === "pending" });
  const [ready, setReady] = useState(false);
  const [regionOpen, setRegionOpen] = useState(false);
  useEffect(() => { setReady(true); }, []);
  const prayer = schedule.prayer;
  const chosenName = WEB_PRAYER_REGIONS.find((item) => item.slug === options.region)?.name ?? "Toshkent shahri";
  const busy = isFetching || isNavigating;
  const changeSelection = (region: string, period: string) => {
    void navigate({ to: ".", search: { region, period }, hash: "jadval", resetScroll: false });
  };

  return (
    <div id="top" className="min-h-screen overflow-hidden bg-background text-foreground">
      <header className="relative z-30 border-b border-foreground/5 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
          <Brand />
          <nav className="hidden items-center gap-8 text-sm font-semibold text-muted-foreground md:flex" aria-label="Asosiy menyu">
            <a className="transition-colors hover:text-primary" href="#imkoniyatlar">Imkoniyatlar</a>
            <a className="transition-colors hover:text-primary" href="#jadval">Namoz vaqtlari</a>
            <a className="transition-colors hover:text-primary" href="#qanday">Qanday ishlaydi</a>
          </nav>
          <a
            href={botUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            Botni ochish
            <ArrowUpRight className="size-4" />
          </a>
        </div>
      </header>

      <main>
        <section className="relative isolate" aria-labelledby="hero-title">
          <img
            src={skyHero.url}
            alt=""
            width={1672}
            height={941}
            fetchPriority="high"
            className="absolute inset-0 -z-20 size-full object-cover object-center"
          />
          <div className="absolute inset-0 -z-10 bg-linear-to-r from-background via-background/95 to-background/55" />
          <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-linear-to-t from-background to-transparent" />
          <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.08fr_0.92fr] lg:px-10 lg:py-28">
            <div className="max-w-2xl animate-fade-up">
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/80 px-4 py-2 text-xs font-extrabold tracking-wide text-primary shadow-sm backdrop-blur">
                <Sparkles className="size-3.5" />
                O‘ZBEKISTON UCHUN · HAR KUNI ANIQ
              </div>
              <h1 id="hero-title" className="font-display text-6xl leading-[0.94] tracking-[-0.035em] text-night sm:text-7xl lg:text-[6.4rem]">
                Har namoz,
                <span className="mt-2 block text-primary">o‘z vaqtida.</span>
              </h1>
              <p className="mt-7 max-w-xl text-base leading-8 text-muted-foreground sm:text-lg">
                Hududingizni tanlang va namoz vaqtlarini shu yerda ko‘ring. Bugungi, haftalik va oylik jadvallar — rasmiy manbadan, bir joyda.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <a
                  href={botUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-primary px-7 text-base font-extrabold text-primary-foreground shadow-xl shadow-primary/25 transition-all hover:-translate-y-1 hover:shadow-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  Telegram botni ochish
                  <ArrowRight className="size-5" />
                </a>
                <a
                  href="#jadval"
                  className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full border border-primary/20 bg-card/75 px-7 text-base font-bold text-primary backdrop-blur transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                  Vaqtlarni ko‘rish
                  <ChevronRight className="size-4" />
                </a>
              </div>
              <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm font-semibold text-muted-foreground">
                <span className="inline-flex items-center gap-2"><Check className="size-4 text-primary" /> 223 hudud</span>
                <span className="inline-flex items-center gap-2"><Check className="size-4 text-primary" /> Toshkent vaqti bilan</span>
                <span className="inline-flex items-center gap-2"><Check className="size-4 text-primary" /> Ro‘yxatdan o‘tishsiz</span>
              </div>
            </div>

            <div id="jadval" className="relative animate-fade-up-delay scroll-mt-28">
              <div className="absolute -inset-5 -z-10 rounded-[2.8rem] bg-gold/15 blur-2xl" />
              <div className="mb-4 rounded-2xl border border-primary/15 bg-card p-4 shadow-sm">
                <p className="mb-2 block text-xs font-extrabold text-primary">Hududingizni tanlang</p>
                <Popover open={regionOpen} onOpenChange={setRegionOpen}>
                  <PopoverTrigger asChild>
                    <Button role="combobox" aria-label="Namoz hududi" aria-expanded={regionOpen} disabled={!ready || busy} variant="outline" className="h-12 w-full justify-between rounded-xl bg-background text-left">
                      <span className="truncate">{chosenName}</span><ChevronsUpDown className="size-4 shrink-0 opacity-60" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] rounded-xl p-0">
                    <Command filter={prayerRegionSearchScore}>
                      <CommandInput placeholder="Shahar yoki tumanni qidiring…" aria-label="Hududni qidirish" />
                      <CommandList aria-label="Hududlar">
                        <CommandEmpty>Hudud topilmadi. Boshqa nom bilan qidiring.</CommandEmpty>
                        <CommandGroup>
                          {WEB_PRAYER_REGIONS.map((region) => <CommandItem key={region.slug} value={`${region.name} ${region.slug}`} onSelect={() => { setRegionOpen(false); changeSelection(region.slug, options.period); }} className="min-h-11 cursor-pointer">
                            <Check aria-hidden="true" className={options.region === region.slug ? "opacity-100" : "opacity-0"} /><span>{region.name}</span>
                          </CommandItem>)}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Jadval davri">
                  {[{ key: "today", name: "Bugun" }, { key: "week", name: "Haftalik" }, { key: "month", name: "Oylik" }].map((item) => (
                    <Button key={item.key} aria-pressed={options.period === item.key} disabled={!ready || busy} variant={options.period === item.key ? "default" : "secondary"} onClick={() => changeSelection(options.region, item.key)} className="h-11 rounded-xl">{item.name}</Button>
                  ))}
                </div>
                {ready && <p className="mt-3 text-xs text-muted-foreground" role="status">{busy ? "Jadval yuklanmoqda…" : "Hudud va davr havolada saqlanadi."}</p>}
              </div>
              <div className="overflow-hidden rounded-[2rem] border border-white/10 bg-night text-primary-foreground shadow-2xl shadow-night/25">
                <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-6 sm:px-8">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gold">
                      <span className="size-2 rounded-full bg-gold" />
                      {prayer ? "Rasmiy jadval" : "Jadval mavjud emas"}
                    </div>
                    <h2 className="font-display text-3xl tracking-tight">{prayer?.regionName ?? chosenName}</h2>
                    <p className="mt-2 text-sm text-primary-foreground/60">{prayer ? prayer.date.split("-").reverse().join(".") : "Bugungi namoz vaqtlari"}</p>
                  </div>
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/8 text-gold">
                    <MoonStar className="size-6" strokeWidth={1.5} />
                  </span>
                </div>

                {prayer?.next ? (
                  <div className="mx-6 mt-6 flex items-center justify-between gap-4 rounded-2xl border border-gold/20 bg-gold/10 px-5 py-4 sm:mx-8">
                    <div>
                      <p className="text-xs font-semibold text-primary-foreground/55">Keyingi namoz</p>
                      <p className="mt-1 font-bold text-gold">{prayer.next.label}</p>
                    </div>
                    <span className="font-display text-4xl text-gold">{prayer.next.time}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-x-6 gap-y-1 px-6 py-6 sm:px-8">
                  {prayerRows.map((row) => (
                    <div key={row.key} className="flex items-center justify-between gap-3 border-b border-white/8 py-3.5 last:border-0">
                      <span className="flex min-w-0 items-center gap-2 text-sm text-primary-foreground/70">
                        <span aria-hidden="true">{row.icon}</span>
                        <span className="truncate">{row.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-base font-bold tracking-tight text-white">{prayer?.times[row.key] ?? "—"}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-3 border-t border-white/10 bg-white/[0.035] px-6 py-5 text-xs text-primary-foreground/55 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                  <span className="inline-flex items-center gap-2"><Clock3 className="size-3.5" /> Toshkent vaqt zonasi</span>
                  <a href={prayer?.sourceUrl ?? `https://namoz-vaqti.uz/lotin/namoz-vaqtlari/${options.region}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-gold hover:underline">
                    namoz-vaqti.uz <ArrowUpRight className="size-3.5" />
                  </a>
                </div>
              </div>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                {prayer ? `Rasmiy manba · Yangilandi: ${new Intl.DateTimeFormat("uz-UZ", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" }).format(new Date(prayer.fetchedAt))}` : schedule.error}
                <button type="button" disabled={busy} onClick={() => { void refetch(); }} className="mx-auto mt-3 flex min-h-11 items-center gap-2 rounded-full px-4 font-bold text-primary disabled:opacity-50"><RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />Qayta yangilash</button>
              </p>
            </div>
          </div>
        </section>

        <section className="border-y border-primary/10 bg-secondary/55">
          <div className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-primary/10 px-5 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-8 lg:px-10">
            {[
              { value: "223", label: "shahar, tuman va viloyat" },
              { value: "6", label: "namoz va quyosh chiqish vaqti" },
              { value: "3", label: "davr: bugun, haftalik, oylik" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4 py-6 sm:justify-center sm:px-6">
                <span className="font-display text-5xl text-primary">{item.value}</span>
                <span className="max-w-48 text-sm font-semibold leading-6 text-muted-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        {options.period !== "today" && (
          <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10" aria-labelledby="period-title">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div><p className="text-xs font-bold uppercase tracking-widest text-primary">Rasmiy namoz jadvali</p><h2 id="period-title" className="mt-2 font-display text-3xl text-night">{options.period === "week" ? "Haftalik" : "Oylik"} jadval · {prayer?.regionName ?? chosenName}</h2></div>
              <p className="text-sm text-muted-foreground">Barcha vaqtlar Toshkent vaqt zonasida.</p>
            </div>
            {prayer ? <div className="overflow-x-auto rounded-2xl border border-primary/15 bg-card" role="region" aria-label="Namoz jadvali" tabIndex={0}>
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">{chosenName} uchun {options.period === "week" ? "haftalik" : "oylik"} namoz vaqtlari</caption>
                <thead className="bg-secondary text-primary"><tr><th scope="col" className="px-5 py-4">Sana</th>{prayerRows.map((row) => <th key={row.key} scope="col" className="px-4 py-4">{row.name}</th>)}</tr></thead>
                <tbody>{prayer.days.map((day) => <tr key={day.date} className={day.date === prayer.date ? "border-t border-primary/10 bg-secondary/50 font-bold" : "border-t border-primary/10"}><th scope="row" className="whitespace-nowrap px-5 py-4">{day.date.split("-").reverse().join(".")}{day.date === prayer.date && <span className="ml-2 text-xs text-primary">Bugun</span>}</th>{prayerRows.map((row) => <td key={row.key} className="px-4 py-4 font-mono">{day.times[row.key]}</td>)}</tr>)}</tbody>
              </table>
            </div> : <p role="alert" className="rounded-2xl border border-primary/15 bg-card p-6 text-muted-foreground">{schedule.error}</p>}
          </section>
        )}

        <section id="imkoniyatlar" className="scroll-mt-20 px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl">
              <p className="mb-4 text-xs font-extrabold uppercase tracking-[0.24em] text-primary">Barcha kerakli vositalar</p>
              <h2 className="font-display text-4xl leading-tight tracking-tight text-night sm:text-5xl">Kundalik ibodatingiz uchun sokin va ishonchli yordamchi.</h2>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {[
                {
                  icon: CalendarDays,
                  number: "01",
                  title: "To‘liq namoz jadvali",
                  text: "Saytda bugungi, haftalik va oylik jadvalni ko‘ring. Kerakli shahar yoki tumanni tanlang.",
                },
                {
                  icon: BellRing,
                  number: "02",
                  title: "Sizga mos eslatmalar",
                  text: "Bomdod, Peshin, Asr, Shom va Xuftonni alohida yoqing. Telegram eslatmalari hozircha ishga tushirilmagan.",
                },
                {
                  icon: CloudSun,
                  number: "03",
                  title: "Ob-havo ham yoningizda",
                  text: "Ob-havo botda mavjud. Bot javoblarini ishga tushirish uchun saqlash xizmati ulanishi kerak.",
                },
              ].map((feature) => (
                <article key={feature.number} className="group rounded-[1.75rem] border border-primary/10 bg-card p-7 shadow-sm transition-all hover:-translate-y-1 hover:border-primary/25 hover:shadow-xl hover:shadow-primary/8 sm:p-8">
                  <div className="flex items-center justify-between">
                    <span className="grid size-12 place-items-center rounded-2xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                      <feature.icon className="size-5" strokeWidth={1.8} />
                    </span>
                    <span className="font-display text-2xl text-primary/25">{feature.number}</span>
                  </div>
                  <h3 className="mt-8 text-xl font-extrabold tracking-tight text-night">{feature.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-muted-foreground">{feature.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="qanday" className="scroll-mt-20 bg-night px-5 py-20 text-primary-foreground sm:px-8 sm:py-24 lg:px-10">
          <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div>
              <p className="mb-4 text-xs font-extrabold uppercase tracking-[0.24em] text-gold">Boshlash juda oson</p>
              <h2 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl">Jadvalingiz uch qadamda.</h2>
              <p className="mt-5 max-w-md text-sm leading-7 text-primary-foreground/60">Telegram shart emas. Hudud va davrni shu saytda tanlang, vaqtlarni ko‘ring va havolani ulashing.</p>
              <a href={botUrl} target="_blank" rel="noreferrer" className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-gold px-6 text-sm font-extrabold text-night transition-transform hover:-translate-y-0.5">
                @{data.username} <ArrowUpRight className="size-4" />
              </a>
            </div>
            <ol className="space-y-3">
              {[
                { icon: MessageCircle, title: "Saytda jadvalni oching", text: "“Vaqtlarni ko‘rish” orqali namoz jadvaliga o‘ting." },
                { icon: MapPin, title: "Hududingizni tanlang", text: "Viloyat, tuman yoki shaharni belgilang — jadval shu hududga moslanadi." },
                { icon: CalendarDays, title: "Kerakli davrni tanlang", text: "Bugungi, haftalik yoki oylik vaqtlarni ko‘ring. Hududingiz havolada saqlanadi." },
              ].map((step, index) => (
                <li key={step.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-5 rounded-3xl border border-white/10 bg-white/[0.045] p-5 sm:p-6">
                  <span className="grid size-12 place-items-center rounded-2xl bg-white/8 text-gold"><step.icon className="size-5" /></span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-foreground/40">0{index + 1}-qadam</p>
                    <h3 className="mt-1 text-lg font-extrabold">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-primary-foreground/55">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-12 sm:px-8" aria-labelledby="faq-title">
          <h2 id="faq-title" className="mb-6 font-display text-3xl text-night">Ko‘p so‘raladigan savollar</h2>
          {[
            { q: "Namoz vaqtlari qayerdan olinadi?", a: "Jadvallar namoz-vaqti.uz rasmiy manbasidan olinadi. Har bir jadval ostida manba havolasi bor. Vaqtlar taxminan hisoblanmaydi." },
            { q: "Sayt uchun Telegram kerakmi?", a: "Yo‘q. Hududni tanlab, bugungi, haftalik va oylik jadvallarni saytda ko‘rishingiz mumkin. Ro‘yxatdan o‘tish talab qilinmaydi." },
            { q: "Eslatmalar hozir ishlaydimi?", a: "Hozir sayt namoz vaqtlarini ko‘rsatadi. Telegram javoblari va avtomatik eslatmalar hali ishga tushirilmagan; ular uchun saqlash xizmati va bot ulanishi yakunlanishi kerak." },
            { q: "Hududni qanday ulashaman?", a: "Hudud va davrni tanlagach, brauzerdagi havolani nusxalang. Havola ochilganda aynan shu hudud jadvali ko‘rinadi." },
          ].map((item) => <details key={item.q} className="mb-3 rounded-2xl border border-primary/10 bg-card p-5"><summary className="cursor-pointer text-sm font-extrabold text-night">{item.q}</summary><p className="mt-4 text-sm leading-7 text-muted-foreground">{item.a}</p></details>)}
        </section>

        <section className="px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
          <div className="mx-auto flex max-w-5xl flex-col items-center text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-primary"><ShieldCheck className="size-6" /></span>
            <h2 className="mt-6 font-display text-4xl tracking-tight text-night sm:text-5xl">Kuningizni namoz vaqtlariga moslang.</h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">Hududingizni tanlang. Bugungi va kelgusi kunlar jadvalini bir joyda ko‘ring.</p>
            <a href="#jadval" className="mt-8 inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-primary px-8 text-base font-extrabold text-primary-foreground shadow-xl shadow-primary/20 transition-all hover:-translate-y-1">
              Namoz jadvalini ko‘rish <ArrowRight className="size-5" />
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-primary/10 px-5 py-8 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <Brand />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="inline-flex items-center gap-1.5"><Languages className="size-3.5" /> Sayt: O‘zbekcha</span>
            <span>Namoz ma’lumotlari: <a className="font-semibold text-primary hover:underline" href="https://namoz-vaqti.uz/" target="_blank" rel="noreferrer">namoz-vaqti.uz</a></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
