// Pure keyboard builders shared by every bot screen. No server imports, so layouts are unit-tested.
import { LANG_LABEL, LANG_ORDER, REGION_ORDER, REGION_SHORT, T, type Lang } from "./i18n";

export type Btn = { text: string; callback_data?: string; url?: string };

export function rows<B>(buttons: B[], perRow: number): B[][] {
  const out: B[][] = [];
  for (let i = 0; i < buttons.length; i += perRow) out.push(buttons.slice(i, i + perRow));
  return out;
}

/** Prayer-first main menu; weather, admin and support remain available. */
export function mainKeyboard(lang: Lang, admin: boolean) {
  const m = T[lang].menu;
  const keyboard = [
    [{ text: m.prayer }, { text: m.prayerReminder }],
    [{ text: m.weather }, { text: m.forecast }],
    [{ text: m.location }, { text: m.reminder }],
    [{ text: m.support }, { text: m.language }],
  ];
  if (admin) keyboard.push([{ text: m.admin }]);
  return { keyboard, resize_keyboard: true, is_persistent: true };
}

/** Language choice as a reply keyboard, one language per row. */
export function languageKeyboard() {
  return {
    keyboard: LANG_ORDER.map((l) => [{ text: LANG_LABEL[l] }]),
    resize_keyboard: true,
    one_time_keyboard: true,
    is_persistent: false,
  };
}

export type RegionRow = { id: number; slug: string; name_uz: string; name_ru: string | null; name_en: string | null };

export function regionLabel(r: RegionRow, lang: Lang) {
  return REGION_SHORT[lang][r.slug] ?? (lang === "ru" ? r.name_ru : lang === "en" ? r.name_en : null) ?? r.name_uz;
}

export function sortRegions<R extends { slug: string }>(list: R[]): R[] {
  const rank = (slug: string) => {
    const i = (REGION_ORDER as readonly string[]).indexOf(slug);
    return i === -1 ? 999 : i;
  };
  return [...list].sort((a, b) => rank(a.slug) - rank(b.slug));
}

/** Regions in two columns with a cancel button (and optional extra rows on top). */
export function regionKeyboard(lang: Lang, regions: RegionRow[], cb: (id: number) => string, cancelCb: string, top: Btn[][] = []) {
  const buttons = sortRegions(regions).map((r) => ({ text: regionLabel(r, lang), callback_data: cb(r.id) }));
  return { inline_keyboard: [...top, ...rows(buttons, 2), [{ text: T[lang].cancel, callback_data: cancelCb }]] };
}

export const DISTRICT_PAGE = 12;

/** Districts in two columns, paged, with back + cancel. */
export function districtKeyboard(
  lang: Lang,
  places: { id: number; label: string }[],
  page: number,
  cb: { place: (id: number) => string; page: (p: number) => string; back: string; cancel: string },
) {
  const pages = Math.max(1, Math.ceil(places.length / DISTRICT_PAGE));
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = places.slice(p * DISTRICT_PAGE, (p + 1) * DISTRICT_PAGE);
  const kb: Btn[][] = rows(
    slice.map((l) => ({ text: l.label, callback_data: cb.place(l.id) })),
    2,
  );
  if (pages > 1) {
    const nav: Btn[] = [];
    if (p > 0) nav.push({ text: "⬅️", callback_data: cb.page(p - 1) });
    nav.push({ text: `${p + 1}/${pages}`, callback_data: "noop" });
    if (p < pages - 1) nav.push({ text: "➡️", callback_data: cb.page(p + 1) });
    kb.push(nav);
  }
  kb.push([
    { text: T[lang].back, callback_data: cb.back },
    { text: T[lang].cancel, callback_data: cb.cancel },
  ]);
  return { inline_keyboard: kb };
}
