// Kaynak: community-portals, portals/de/arbeitnow-search/cli/src/helpers.ts
// https://github.com/ai-job-search-dev/community-portals (MIT, Mads Lorentzen and contributors)
// Degisiklik: Ag istegi atan ve hata yazan kisimlar cikarildi. Butun istekler program/sinir.ts uzerinden gider.
// Burada yalnizca gelen sayfayi okuyan kod var.

// Data source: Arbeitnow's public job-board JSON API (https://www.arbeitnow.com/api/job-board-api).
// No authentication required. The API's own response embeds its terms: "This is a free public
// API for jobs, please do not abuse." (see meta.terms in any response) — keep volume low.
//
// IMPORTANT: this API does NOT support server-side keyword/location/remote filtering, despite
// looking like it might. Verified during development: passing ?search=, ?q=, ?title=,
// ?keyword=, ?tags=, ?location=, or a gibberish param name+value all return the exact same
// result set (identical first job, byte-for-byte), and ?remote=true still returns a mix of
// remote:true and remote:false jobs. Only ?page=<n> genuinely changes the response. This CLI
// therefore fetches one server page (default page 1, ~300 jobs) per call and filters
// client-side against title/company_name/tags/location/created_at — it does not scan multiple
// pages automatically, since the API has no "last page" and jobs are just chronological, not
// search-indexed.

export const BASE_URL = "https://www.arbeitnow.com"
export const API_URL = "https://www.arbeitnow.com/api/job-board-api"

/** Strip terminal control characters (ESC, C0, C1, DEL) from every string in a value, before JSON output. */
export function cleanDeep<T>(value: T, keepNewlines = false): T {
  if (typeof value === "string") return stripControl(value, keepNewlines) as T
  if (Array.isArray(value)) return value.map((v) => cleanDeep(v, keepNewlines)) as T
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanDeep(v, keepNewlines)])) as T
  }
  return value
}

/** Strip terminal control characters (ESC, C0, C1, DEL) from remote text before printing it. */
export function stripControl(text: string, keepNewlines = false): string {
  return keepNewlines
    ? text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "")
    : text.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
}

export interface ApiJob {
  slug: string
  company_name: string
  title: string
  description: string
  remote: boolean
  url: string
  tags: string[]
  job_types: string[]
  location: string
  created_at: number
}

export interface ApiResponse {
  data: ApiJob[]
  links: { first: string; last: string | null; prev: string | null; next: string | null }
  meta: { current_page: number; per_page: number }
}

function stripTags(html: string): string {
  // Collapse runs of spaces but keep newlines, so paragraph and list breaks survive.
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .trim()
}

function numericEntity(cp: number): string {
  return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""
}

// Arbeitnow job descriptions (many originally in German) use named HTML entities for
// accented characters — e.g. "&uuml;bernimmst", "Gesch&auml;ftsmodelle", "&Uuml;bernahme" —
// not just numeric entities. Confirmed live: a real posting's description came through with
// literal "&uuml;" text until this table was added. Covers the Latin-1 letters that appear in
// German (and other Western European languages) plus common punctuation entities.
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  auml: "ä", ouml: "ö", uuml: "ü", szlig: "ß",
  Auml: "Ä", Ouml: "Ö", Uuml: "Ü",
  eacute: "é", egrave: "è", ecirc: "ê", euml: "ë",
  Eacute: "É", Egrave: "È", Ecirc: "Ê", Euml: "Ë",
  aacute: "á", agrave: "à", acirc: "â", atilde: "ã", aring: "å", aelig: "æ",
  Aacute: "Á", Agrave: "À", Acirc: "Â", Atilde: "Ã", Aring: "Å", AElig: "Æ",
  iacute: "í", igrave: "ì", icirc: "î", iuml: "ï",
  Iacute: "Í", Igrave: "Ì", Icirc: "Î", Iuml: "Ï",
  oacute: "ó", ograve: "ò", ocirc: "ô", otilde: "õ", oslash: "ø",
  Oacute: "Ó", Ograve: "Ò", Ocirc: "Ô", Otilde: "Õ", Oslash: "Ø",
  uacute: "ú", ugrave: "ù", ucirc: "û",
  Uacute: "Ú", Ugrave: "Ù", Ucirc: "Û",
  ntilde: "ñ", Ntilde: "Ñ", ccedil: "ç", Ccedil: "Ç",
  yacute: "ý", yuml: "ÿ", Yacute: "Ý",
  hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  copy: "©", reg: "®", trade: "™", euro: "€",
}

export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z]+));/g, (full, dec, hex, name) => {
    if (dec !== undefined) return numericEntity(parseInt(dec, 10))
    if (hex !== undefined) return numericEntity(parseInt(hex, 16))
    return Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name]! : full
  })
}

/** Convert the API's raw description HTML to clean plain text with paragraph breaks. */
export function cleanDescription(html: string): string | null {
  const withBreaks = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
  const text = decodeHtmlEntities(stripTags(withBreaks)).replace(/\n{2,}/g, "\n").trim()
  return text || null
}
