// İlana göre CV ve ön yazı. İki dosyadan beslenir:
//   veri/cv.json             kullanıcının kendi bilgileri, CV'sindeki gibi
//   veri/basvuru/<id>.json   Claude'un ilana göre seçip sıraladığı metin
// Tarihler, şirketler ve okullar her zaman cv.json'dan gelir. Claude'un yazdığı her madde ve beceri
// cv.json'daki bir yere dayanmak zorundadır; dayanağı olmayan reddedilir (bak: basvuruSorunlari).
import { GRI, KOYU, MAVI, Pdf, type Yazi } from "./pdf.ts"
import { BAGLAR, BAS, PAKET, xml, zip } from "./zip.ts"

/** Bir iş, okul ya da proje */
export interface Kayit {
  id: string
  /** Unvan, derece ya da projenin adı */
  unvan: string
  kurum: string
  yer?: string
  bas?: string
  /** "devam": sürüyor */
  bit?: string
  maddeler: string[]
}

export interface Cv {
  ad: string
  iletisim: { yer?: string; telefon?: string; eposta?: string; baglantilar?: string[] }
  deneyim: Kayit[]
  projeler: Kayit[]
  egitim: Kayit[]
  beceriler: string[]
  belgeler: string[]
  diller: Record<string, string>
}

export interface SecilenKayit {
  id: string
  /** Unvanın ilan dilindeki karşılığı; yoksa cv.json'daki kalır */
  unvan?: string
  /** kaynak: cv.json'daki maddenin sırası, 1'den başlar; iki madde birleştirildiyse [1, 2] */
  maddeler?: { kaynak: number | number[]; metin: string }[]
}
/** Düz metin cv.json'da aynen geçer; çevrildiyse kaynak oradaki hâlidir. */
export type Dayanakli = string | { metin: string; kaynak: string }

export interface Basvuru {
  dil: "en" | "de"
  cv: {
    baslik: string
    ozet: string
    beceriler: { grup?: string; liste: Dayanakli[] }[]
    deneyim: SecilenKayit[]
    projeler?: SecilenKayit[]
    egitim: SecilenKayit[]
    belgeler?: Dayanakli[]
    /** kaynak: cv.json'daki dil adı */
    diller: { kaynak: string; metin: string; seviye: string }[]
  }
  /** Yalnızca ilan kaydındaki ad bozuksa: şirketin ilan metninde geçen adı */
  sirket?: string
  onyazi: { konu: string; hitap: string; paragraflar: string[]; kapanis: string }
  /** İlanın istediği ama kullanıcıda olmayanlar, kısa: "Kubernetes" */
  eksikler: string[]
}

const BOLUMLER = ["deneyim", "projeler", "egitim"] as const
const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v)
const dolu = (v: unknown): v is string => typeof v === "string" && v.trim() !== ""
const metinler = (v: unknown): v is string[] => Array.isArray(v) && v.every(dolu)
/** Bir nesnenin içindeki bütün metinler */
const metinleri = (x: unknown): string[] => typeof x === "string" ? [x] : x !== null && typeof x === "object" ? Object.values(x).flatMap(metinleri) : []
const kucuk = (m: string) => m.normalize("NFC").replace(/İ/g, "i").toLowerCase().replace(/\s+/g, " ").trim()

// --------------------------------------------------------------------------- denetim

export function cvSorunlari(c: unknown): string[] {
  if (!nesne(c)) return ["cv.json bir JSON nesnesi olmalı"]
  const s: string[] = []
  if (!dolu(c.ad)) s.push("ad: boş")
  const i = c.iletisim
  if (!nesne(i)) s.push("iletisim: nesne olmalı")
  else {
    for (const a of ["yer", "telefon", "eposta"]) if (i[a] !== undefined && !dolu(i[a])) s.push(`iletisim.${a}: boş; yoksa hiç yazma`)
    if (i.baglantilar !== undefined && !(metinler(i.baglantilar) && i.baglantilar.every((b) => /^https?:\/\/[^\s<>"]+$/.test(b)))) s.push("iletisim.baglantilar: https:// ile başlayan adresler olmalı")
  }
  const idler = new Set<string>()
  for (const b of BOLUMLER) {
    const l = c[b]
    if (!Array.isArray(l)) {
      s.push(`${b}: liste olmalı (yoksa [])`)
      continue
    }
    for (const k of l) {
      const ad = `${b} ${nesne(k) && dolu(k.id) ? k.id : "?"}`
      if (!nesne(k) || !dolu(k.id) || !dolu(k.unvan) || typeof k.kurum !== "string") s.push(`${ad}: id, unvan ve kurum gerekli`)
      else if (idler.has(k.id)) s.push(`${ad}: id iki kez kullanılmış`)
      else idler.add(k.id)
      if (nesne(k)) {
        if (!metinler(k.maddeler)) s.push(`${ad}: maddeler metin listesi olmalı (yoksa [])`)
        for (const a of ["yer", "bas", "bit"]) if (k[a] !== undefined && !dolu(k[a])) s.push(`${ad}: ${a} boş; yoksa hiç yazma`)
      }
    }
  }
  if (!metinler(c.beceriler)) s.push("beceriler: metin listesi olmalı")
  if (!metinler(c.belgeler)) s.push("belgeler: metin listesi olmalı (yoksa [])")
  if (!nesne(c.diller) || !Object.values(c.diller).every(dolu)) s.push('diller: {"İngilizce": "C1"} biçiminde olmalı')
  return s
}

const sayilar = (m: string) => [...m.matchAll(/\d+(?:[.,]\d+)*/g)].map((x) => x[0].replace(/[.,]/g, ""))
/** Kelime olarak geçiyor mu? "C", "C++" içinde sayılmaz. */
function geciyor(metin: string, aranan: string): boolean {
  const a = kucuk(aranan).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`(?<![\\p{L}\\p{N}])${a}(?![\\p{L}\\p{N}+#])`, "u").test(kucuk(metin))
}
/** Kıdem bildiren kelimeler: CV'de karşılığı yoksa unvana eklenemez. */
const KIDEM: [RegExp, RegExp][] = [
  [/\b(senior|principal|expert|experte|expertin)\b/i, /senior|principal|expert|kıdemli|uzman/i],
  [/\b(lead|leader|head|manager|managerin|director|chief|supervisor)\b|leiter|leitung|leitend/i, /lead|\bled\b|head|manage|director|chief|supervis|leit|müdür|yönetici|lider|şef|amir|direktör|başkan|sorumlu/i],
]

/** Biçim sorunları ve cv.json'da dayanağı olmayan ifadeler. Boş liste: yazılabilir. */
export function basvuruSorunlari(b: unknown, cv: Cv, ek: { ilan: string; profil: string }): string[] {
  if (!nesne(b) || !nesne(b.cv) || !nesne(b.onyazi)) return ["dosyada dil, cv, onyazi ve eksikler alanları olmalı"]
  const s: string[] = []
  const c = b.cv
  const o = b.onyazi
  if (b.dil !== "en" && b.dil !== "de") s.push('dil: "en" ya da "de" olmalı')
  if (!dolu(c.baslik)) s.push("cv.baslik: boş")
  if (!dolu(c.ozet)) s.push("cv.ozet: boş")
  if (!Array.isArray(c.beceriler) || !c.beceriler.every((g) => nesne(g) && Array.isArray(g.liste) && (g.grup === undefined || dolu(g.grup)))) s.push('cv.beceriler: [{"grup": "...", "liste": [...]}] biçiminde olmalı')
  if (c.belgeler !== undefined && !Array.isArray(c.belgeler)) s.push("cv.belgeler: liste olmalı")
  if (!Array.isArray(c.diller) || !c.diller.every((d) => nesne(d) && dolu(d.kaynak) && dolu(d.metin) && dolu(d.seviye))) s.push("cv.diller: her dilde kaynak, metin ve seviye olmalı")
  for (const a of BOLUMLER) if (!(a === "projeler" && c[a] === undefined) && !(Array.isArray(c[a]) && (c[a] as unknown[]).every((k) => nesne(k) && dolu(k.id)))) s.push(`cv.${a}: liste olmalı, her kayıtta id bulunmalı`)
  for (const a of ["konu", "hitap", "kapanis"]) if (!dolu(o[a])) s.push(`onyazi.${a}: boş`)
  if (!metinler(o.paragraflar) || !o.paragraflar.length) s.push("onyazi.paragraflar: metin listesi olmalı")
  if (!metinler(b.eksikler)) s.push("eksikler: metin listesi olmalı (yoksa [])")
  if (s.length) return s

  const v = b as unknown as Basvuru
  if (b.sirket !== undefined && !(dolu(b.sirket) && geciyor(ek.ilan, b.sirket))) s.push("sirket: ilan metninde aynen geçmeli; ilan kaydındaki ad doğruysa hiç yazma")
  const hepsi = [
    ...BOLUMLER.flatMap((a) => cv[a].flatMap((k) => [k.unvan, k.kurum, k.yer ?? "", k.bas ?? "", k.bit ?? "", ...k.maddeler])),
    ...cv.beceriler,
    ...cv.belgeler,
    ...Object.entries(cv.diller).flat(),
  ].join("\n")
  const sayiBak = (nerede: string, metin: string, kaynak: string) => {
    const olan = new Set(sayilar(kaynak))
    for (const n of sayilar(metin)) if (!olan.has(n)) s.push(`${nerede}: "${n}" sayısı kullanıcının bilgilerinde yok`)
  }
  const kidemBak = (nerede: string, metin: string, kaynak: string) => {
    for (const [yazilan, karsilik] of KIDEM) {
      const m = metin.match(yazilan)
      if (m && !karsilik.test(kaynak)) s.push(`${nerede}: "${m[0]}" kullanıcının unvanlarında yok`)
    }
  }

  const unvanlar = `${cv.deneyim.map((k) => k.unvan).join("\n")}\n${ek.profil}`
  kidemBak("cv.baslik", v.cv.baslik, unvanlar)
  sayiBak("cv.baslik", v.cv.baslik, hepsi)
  kidemBak("cv.ozet", v.cv.ozet, `${hepsi}\n${ek.profil}`)
  sayiBak("cv.ozet", v.cv.ozet, `${hepsi}\n${ek.profil}`)
  for (const a of BOLUMLER) {
    const gorulen = new Set<string>()
    for (const k of v.cv[a] ?? []) {
      const asil = cv[a].find((x) => x.id === k.id)
      if (!asil || gorulen.has(k.id)) {
        s.push(`cv.${a}: "${k.id}" ${asil ? "iki kez yazılmış" : "cv.json'da yok"}`)
        continue
      }
      gorulen.add(k.id)
      if (k.unvan !== undefined) {
        if (!dolu(k.unvan)) s.push(`${k.id}: unvan boş`)
        else {
          kidemBak(`${k.id} unvanı`, k.unvan, asil.unvan)
          sayiBak(`${k.id} unvanı`, k.unvan, asil.unvan)
        }
      }
      if (k.maddeler !== undefined && !Array.isArray(k.maddeler)) {
        s.push(`${k.id}: maddeler liste olmalı`)
        continue
      }
      ;(k.maddeler ?? []).forEach((m, i) => {
        const ad = `${k.id}, ${i + 1}. madde`
        const sira = [m?.kaynak].flat()
        if (!dolu(m?.metin)) s.push(`${ad}: metin boş`)
        else if (!sira.length || sira.some((n) => !Number.isInteger(n) || !asil.maddeler[n! - 1])) s.push(`${ad}: kaynak, cv.json'daki maddenin sırası olmalı (1-${asil.maddeler.length})`)
        else sayiBak(ad, m.metin, [asil.unvan, ...sira.map((n) => asil.maddeler[n - 1])].join("\n"))
      })
    }
  }
  const dayanakBak = (nerede: string, l: Dayanakli[]) => {
    for (const x of l) {
      const metin = typeof x === "string" ? x : x?.metin
      const kaynak = typeof x === "string" ? x : x?.kaynak
      if (!dolu(metin) || !dolu(kaynak)) s.push(`${nerede}: boş madde`)
      else if (!geciyor(hepsi, kaynak)) s.push(`${nerede}: "${kaynak}" kullanıcının bilgilerinde yok. Aynı şeyin çevirisiyse {"metin": "...", "kaynak": "cv.json'daki hâli"} yaz; değilse çıkar`)
      else sayiBak(nerede, metin, hepsi)
    }
  }
  for (const g of v.cv.beceriler) dayanakBak("cv.beceriler", g.liste)
  dayanakBak("cv.belgeler", v.cv.belgeler ?? [])
  for (const d of v.cv.diller) {
    const asil = Object.hasOwn(cv.diller, d.kaynak) ? cv.diller[d.kaynak] : null
    const duzey = (m: string) => m.toUpperCase().match(/\b[ABC][12]\b/g)?.join() ?? ""
    if (!asil) s.push(`cv.diller: "${d.kaynak}" cv.json'da yok`)
    else if (duzey(d.seviye) !== duzey(asil)) s.push(`cv.diller: ${d.kaynak} seviyesi cv.json'da "${asil}"`)
  }
  const yazi = [v.onyazi.konu, ...v.onyazi.paragraflar].join("\n")
  // Belgeler olduğu gibi gönderilebilmeli: "[şirket adı]" ya da "XXX" gibi doldurulacak yer kalmaz.
  for (const m of metinleri([v.cv, v.onyazi]).join("\n").matchAll(/\[[^\]]*\]|\bX{3,}\b|_{3,}/g)) {
    s.push(`doldurulacak boşluk kalmış: "${m[0]}". Cümleyi eldeki bilgiyle tamamla ya da çıkar`)
  }
  sayiBak("onyazi", yazi, `${hepsi}\n${ek.profil}\n${ek.ilan}`)
  const cvMetni = [v.cv.baslik, v.cv.ozet, ...v.cv.beceriler.flatMap((g) => [g.grup ?? "", ...g.liste.map((x) => typeof x === "string" ? x : x.metin)]), ...BOLUMLER.flatMap((a) => (v.cv[a] ?? []).flatMap((k) => (k.maddeler ?? []).map((m) => m.metin)))].join("\n")
  for (const e of v.eksikler) if (geciyor(cvMetni, e)) s.push(`"${e}" hem eksikler listesinde hem CV metninde`)
  return s
}

/** Seçime girmeyen işler: CV'de boşluk bırakır */
export const girmeyenler = (b: Basvuru, cv: Cv) => cv.deneyim.filter((k) => !b.cv.deneyim.some((x) => x.id === k.id))

// --------------------------------------------------------------------------- sayfa düzeni (Word ve PDF aynı listeden yazılır)

type Parca =
  | { tur: "ad" | "unvan" | "bolum" | "metin" | "konu" | "madde" | "adres"; metin: string }
  | { tur: "iletisim"; parcalar: { metin: string; url?: string }[] }
  | { tur: "kayit"; metin: string; alt: string; tarih: string }
  | { tur: "beceri"; grup: string; metin: string }

const ETIKET = {
  en: { ozet: "Profile", beceriler: "Key skills", deneyim: "Experience", projeler: "Projects", egitim: "Education", belgeler: "Certificates", diller: "Languages", devam: "present", yerel: "en-GB" },
  de: { ozet: "Profil", beceriler: "Kenntnisse", deneyim: "Berufserfahrung", projeler: "Projekte", egitim: "Ausbildung", belgeler: "Zertifikate", diller: "Sprachen", devam: "heute", yerel: "de-DE" },
}

function iletisim(cv: Cv): Parca {
  const { yer, telefon, eposta, baglantilar } = cv.iletisim
  return {
    tur: "iletisim",
    parcalar: [
      ...[yer, telefon].filter(dolu).map((metin) => ({ metin })),
      ...(eposta ? [{ metin: eposta, url: `mailto:${eposta}` }] : []),
      ...(baglantilar ?? []).map((url) => ({ metin: url.replace(/^https?:\/\/(www\.)?|\/$/g, ""), url })),
    ],
  }
}

export function cvDuzeni(b: Basvuru, cv: Cv): Parca[] {
  const e = ETIKET[b.dil]
  const yalin = (x: Dayanakli) => typeof x === "string" ? x : x.metin
  const tarih = (k: Kayit) => [k.bas, k.bit === "devam" ? e.devam : k.bit].filter(dolu).join(" – ")
  const p: Parca[] = [{ tur: "ad", metin: cv.ad }, { tur: "unvan", metin: b.cv.baslik }, iletisim(cv), { tur: "bolum", metin: e.ozet }, { tur: "metin", metin: b.cv.ozet }]
  const gruplar = b.cv.beceriler.filter((g) => g.liste.length)
  if (gruplar.length) p.push({ tur: "bolum", metin: e.beceriler }, ...gruplar.map((g): Parca => ({ tur: "beceri", grup: g.grup ?? "", metin: g.liste.map(yalin).join(", ") })))
  for (const a of BOLUMLER) {
    // Sıra cv.json'daki gibi kalır (en yeni başta); ilana göre değişen, maddelerin sırasıdır.
    const secilen = cv[a].flatMap((k) => (b.cv[a] ?? []).filter((x) => x.id === k.id).map((x) => ({ k, x })))
    if (!secilen.length) continue
    p.push({ tur: "bolum", metin: e[a] })
    for (const { k, x } of secilen) {
      p.push({ tur: "kayit", metin: x.unvan ?? k.unvan, alt: [k.kurum, k.yer].filter(dolu).join(", "), tarih: tarih(k) })
      for (const m of x.maddeler ?? []) p.push({ tur: "madde", metin: m.metin })
    }
  }
  if (b.cv.belgeler?.length) p.push({ tur: "bolum", metin: e.belgeler }, ...b.cv.belgeler.map((x): Parca => ({ tur: "madde", metin: yalin(x) })))
  if (b.cv.diller.length) p.push({ tur: "bolum", metin: e.diller }, { tur: "metin", metin: b.cv.diller.map((d) => `${d.metin} (${d.seviye})`).join(", ") })
  return p
}

export function onyaziDuzeni(b: Basvuru, cv: Cv, ilan: { sirket: string | null; yer: string | null }, bugun: Date): Parca[] {
  return [
    { tur: "ad", metin: cv.ad },
    iletisim(cv),
    { tur: "adres", metin: [ilan.sirket, ilan.yer].filter(dolu).join("\n") },
    { tur: "adres", metin: bugun.toLocaleDateString(ETIKET[b.dil].yerel, { day: "numeric", month: "long", year: "numeric" }) },
    { tur: "konu", metin: b.onyazi.konu },
    ...[b.onyazi.hitap, ...b.onyazi.paragraflar, b.onyazi.kapanis, cv.ad].map((metin): Parca => ({ tur: "metin", metin })),
  ]
}

// --------------------------------------------------------------------------- PDF

export function pdf(parcalar: Parca[], baslik: string, dil: string, yaziTipi: [Uint8Array, Uint8Array]): { veri: Uint8Array; sayfa: number } {
  const p = new Pdf(yaziTipi, 54)
  const x = p.kenar
  let bekleyen: Yazi[] = []
  // Başlık, altındaki ilk satırdan ayrı sayfada kalmasın.
  const yaz = (l: Yazi[], bekle = false) => {
    bekleyen.push(...l)
    if (bekle) return
    p.blok(bekleyen)
    bekleyen = []
  }
  const duz = (m: string, once: number): Yazi => ({ m, f: 0, boy: 10.5, renk: KOYU, x, once })
  for (const k of parcalar) {
    if (k.tur === "ad") yaz([{ m: k.metin, f: 1, boy: 20, renk: KOYU, x, once: 0 }])
    else if (k.tur === "unvan") yaz([{ m: k.metin, f: 0, boy: 12.5, renk: MAVI, x, once: 0 }])
    else if (k.tur === "iletisim") yaz(k.parcalar.length ? [{ m: k.parcalar.map((y) => y.metin).join("  ·  "), f: 0, boy: 9.5, renk: GRI, x, once: 2, baglar: k.parcalar.flatMap((y) => y.url ? [{ m: y.metin, url: y.url }] : []) }] : [])
    else if (k.tur === "bolum") yaz([{ m: k.metin, f: 1, boy: 12, renk: KOYU, x, once: 12, cizgi: true }], true)
    else if (k.tur === "kayit") {
      yaz([{ m: k.metin, f: 1, boy: 10.5, renk: KOYU, x, once: 8, sag: k.tarih }, ...(k.alt ? [{ m: k.alt, f: 0 as const, boy: 10, renk: GRI, x, once: 0 }] : [])])
    } else if (k.tur === "madde") yaz([{ ...duz(k.metin, 2), x: x + 14, on: { m: "•", x: x + 3 } }])
    else if (k.tur === "beceri") yaz([duz(k.grup ? `${k.grup}: ${k.metin}` : k.metin, 5)])
    else if (k.tur === "konu") yaz([{ m: k.metin, f: 1, boy: 11, renk: KOYU, x, once: 20 }])
    else if (k.tur === "metin") yaz([duz(k.metin, 7)])
    else yaz(k.metin.split("\n").filter(Boolean).map((m, i) => duz(m, i ? 0 : 18)))
  }
  return { veri: p.bitir(baslik, dil, p.sayfaSayisi > 1), sayfa: p.sayfaSayisi }
}

// --------------------------------------------------------------------------- Word

export function word(parcalar: Parca[], baslik: string, dil: "en" | "de"): Uint8Array {
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  const TUR = "application/vnd.openxmlformats-officedocument.wordprocessingml"
  const urller: string[] = []
  const yazi = (m: string, ozellik = "") => `<w:r>${ozellik ? `<w:rPr>${ozellik}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(m)}</w:t></w:r>`
  const par = (stil: string, ic: string) => `<w:p><w:pPr><w:pStyle w:val="${stil}"/></w:pPr>${ic}</w:p>`
  const govde = parcalar.map((k) => {
    if (k.tur === "adres") return par("Adres", k.metin.split("\n").map((m) => yazi(m)).join("<w:r><w:br/></w:r>"))
    if (k.tur === "beceri") return par("Normal", (k.grup ? yazi(`${k.grup}: `, "<w:b/>") : "") + yazi(k.metin))
    if (k.tur === "kayit") return par("Heading2", yazi(k.metin) + (k.tarih ? `<w:r><w:tab/></w:r><w:r><w:rPr><w:b w:val="0"/><w:color w:val="666E7A"/></w:rPr><w:t xml:space="preserve">${xml(k.tarih)}</w:t></w:r>` : "")) + (k.alt ? par("Kurum", yazi(k.alt)) : "")
    if (k.tur === "iletisim") {
      return par("Iletisim", k.parcalar.map((y) => {
        if (!y.url) return yazi(y.metin)
        urller.push(y.url)
        return `<w:hyperlink r:id="rBag${urller.length}">${yazi(y.metin)}</w:hyperlink>`
      }).join(yazi("  ·  ")))
    }
    return par({ ad: "Title", unvan: "Subtitle", bolum: "Heading1", konu: "Konu", madde: "ListBullet", metin: "Normal" }[k.tur], yazi(k.metin))
  }).join("")

  const stil = (id: string, ad: string, ppr: string, rpr: string, ek = "") => `<w:style w:type="paragraph" w:styleId="${id}"${id === "Normal" ? ' w:default="1"' : ""}><w:name w:val="${ad}"/>${id === "Normal" ? "" : `<w:basedOn w:val="Normal"/>${ek}`}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`
  const sonraki = '<w:next w:val="Normal"/>'
  return zip([
    [
      "[Content_Types].xml",
      `${BAS}<Types xmlns="${PAKET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TUR}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TUR}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${TUR}.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    ],
    ["_rels/.rels", `${BAS}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${BAGLAR}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${PAKET}/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ["docProps/core.xml", `${BAS}<cp:coreProperties xmlns:cp="${PAKET}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xml(baslik)}</dc:title></cp:coreProperties>`],
    [
      "word/document.xml",
      `${BAS}<w:document xmlns:w="${W}" xmlns:r="${BAGLAR}"><w:body>${govde}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1021" w:right="1134" w:bottom="1021" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    ],
    [
      "word/_rels/document.xml.rels",
      `${BAS}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${BAGLAR}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${BAGLAR}/numbering" Target="numbering.xml"/>${urller.map((u, i) => `<Relationship Id="rBag${i + 1}" Type="${BAGLAR}/hyperlink" Target="${xml(u)}" TargetMode="External"/>`).join("")}</Relationships>`,
    ],
    [
      "word/numbering.xml",
      `${BAS}<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="284" w:hanging="227"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    ],
    [
      "word/styles.xml",
      `${BAS}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:color w:val="1F242E"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="${ETIKET[dil].yerel}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      stil("Normal", "Normal", '<w:spacing w:after="120"/>', "") +
      stil("Title", "Title", '<w:spacing w:after="0"/>', '<w:b/><w:sz w:val="40"/><w:szCs w:val="40"/>', sonraki) +
      stil("Subtitle", "Subtitle", '<w:spacing w:after="40"/>', '<w:color w:val="0563C1"/><w:sz w:val="25"/><w:szCs w:val="25"/>', sonraki) +
      stil("Iletisim", "Contact", '<w:spacing w:after="60"/>', '<w:color w:val="666E7A"/><w:sz w:val="19"/><w:szCs w:val="19"/>') +
      stil("Heading1", "heading 1", '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="2" w:color="BFC5CF"/></w:pBdr><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>', sonraki) +
      stil("Heading2", "heading 2", '<w:keepNext/><w:tabs><w:tab w:val="right" w:pos="9638"/></w:tabs><w:spacing w:before="120" w:after="0"/><w:outlineLvl w:val="1"/>', "<w:b/>", sonraki) +
      stil("Kurum", "Employer", '<w:keepNext/><w:spacing w:after="40"/>', '<w:color w:val="666E7A"/>') +
      stil("Adres", "Recipient", '<w:spacing w:before="360"/>', "") +
      stil("Konu", "Subject", '<w:spacing w:before="360" w:after="200"/>', "<w:b/>", sonraki) +
      stil("ListBullet", "List Bullet", '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="40"/>', "") +
      "</w:styles>",
    ],
  ])
}
