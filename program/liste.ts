// Sonuç listesini kullanıcının saklayabileceği bir dosyaya çevirir: Excel ya da PDF.
// Hazır kütüphane kullanılmaz; ikisi de küçük ve sabit biçimli olduğu için burada yazılır.
import { deflateSync } from "node:zlib"

export interface Satir {
  no: number
  sirket: string
  baslik: string
  yer: string
  /** İlanın istediği dil: "Akıcı İngilizce; Almanca avantaj". Hiç boş kalmaz. */
  dil: string
  neden: string
  dikkat: string
  site: string
  /** YYYY-AA-GG */
  tarih: string | null
  url: string
}

export interface Liste {
  baslik: string
  /** "37 ilan okudum…", "Elediklerim…" gibi satırlar */
  ozet: string[]
  satirlar: Satir[]
}

const kodla = (m: string) => new TextEncoder().encode(m)
const sade = (m: string) => m.replace(/<br\s*\/?>/gi, " ").replace(/\*\*|`/g, "").replace(/\\\|/g, "|").replace(/\s+/g, " ").trim()

/** Sonuç dosyasındaki tablo: | # | [Şirket, Unvan](bağlantı) | Yer | Dil şartı | Neden uygun | Dikkat | */
export function tabloOku(metin: string): { ozet: string[]; satirlar: { no: number; ad: string; url: string; yer: string; dil: string; neden: string; dikkat: string }[] } {
  const ust = metin.split(/^\s*(?:\*\*)?Bağlantılar:?/m)[0]
  const satirlar = []
  const ozet = []
  for (const s of ust.split(/\r?\n/)) {
    if (!s.trim().startsWith("|")) {
      if (s.trim()) ozet.push(sade(s).replace(/:$/, "."))
      continue
    }
    const h = s.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((x) => x.trim())
    if (!/^\d+$/.test(h[0])) continue
    const bag = h[1]?.match(/^\[(.+)\]\((https?:\/\/[^\s()]+)\)$/)
    if (h.length !== 6 || !bag) throw new Error(`tablodaki ${h[0]}. satır beklenen biçimde değil. Sütunlar: # | [Şirket, Unvan](bağlantı) | Yer | Dil şartı | Neden uygun | Dikkat`)
    if (!/\p{L}/u.test(h[3])) throw new Error(`tablodaki ${h[0]}. satırda dil şartı boş; ilanda yoksa "Yazmıyor (ilan Almanca)" gibi yaz`)
    satirlar.push({ no: Number(h[0]), ad: sade(bag[1]), url: bag[2], yer: sade(h[2]), dil: sade(h[3]), neden: sade(h[4]), dikkat: sade(h[5]) })
  }
  return { ozet, satirlar }
}

// --------------------------------------------------------------------------- Excel

const xml = (m: string) =>
  m
    // deno-lint-ignore no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

function crc32(b: Uint8Array): number {
  let c = ~0
  for (const x of b) {
    c ^= x
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return ~c >>> 0
}

function birlestir(p: Uint8Array[]): Uint8Array {
  const b = new Uint8Array(p.reduce((n, x) => n + x.length, 0))
  let i = 0
  for (const x of p) {
    b.set(x, i)
    i += x.length
  }
  return b
}

/** Sıkıştırmasız zip. */
function zip(dosyalar: [string, string][]): Uint8Array {
  const sayi = (...a: [number, 2 | 4][]) => {
    const b = new Uint8Array(a.reduce((n, [, u]) => n + u, 0))
    const v = new DataView(b.buffer)
    let i = 0
    for (const [n, u] of a) {
      if (u === 2) v.setUint16(i, n, true)
      else v.setUint32(i, n, true)
      i += u
    }
    return b
  }
  const govde: Uint8Array[] = []
  const dizin: Uint8Array[] = []
  let yer = 0
  for (const [ad, icerik] of dosyalar) {
    const a = kodla(ad)
    const v = kodla(icerik)
    // sürüm, bayrak, yöntem, saat, tarih (1 Ocak 1980), crc, boy, boy, ad boyu, ek boyu
    const ortak: [number, 2 | 4][] = [[20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2], [crc32(v), 4], [v.length, 4], [v.length, 4], [a.length, 2], [0, 2]]
    const bas = sayi([0x04034b50, 4], ...ortak)
    govde.push(bas, a, v)
    dizin.push(sayi([0x02014b50, 4], [20, 2], ...ortak, [0, 2], [0, 2], [0, 2], [0, 4], [yer, 4]), a)
    yer += bas.length + a.length + v.length
  }
  const boy = dizin.reduce((n, x) => n + x.length, 0)
  return birlestir([...govde, ...dizin, sayi([0x06054b50, 4], [0, 2], [0, 2], [dosyalar.length, 2], [dosyalar.length, 2], [boy, 4], [yer, 4], [0, 2])])
}

const SUTUNLAR: [string, number][] = [
  ["No", 6],
  ["Şirket", 26],
  ["İlan", 38],
  ["Yer", 22],
  ["Dil şartı", 28],
  ["Neden uygun", 42],
  ["Dikkat", 42],
  ["Yayın tarihi", 14],
  ["Site", 16],
  ["Bağlantı", 60],
]

export function excel(l: Liste): Uint8Array {
  const BAS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  const ANA = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  const BAGLAR = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  const PAKET = "http://schemas.openxmlformats.org/package/2006"
  const harf = (i: number) => String.fromCharCode(65 + i)
  // Biçimler (styles.xml sırası): 0 düz, 1 başlık, 2 metin, 3 bağlantı, 4 tarih, 5 numara
  const metin = (yer: string, m: string, b: number) => `<c r="${yer}" s="${b}" t="inlineStr"><is><t xml:space="preserve">${xml(m)}</t></is></c>`
  const satirlar = [`<row r="1">${SUTUNLAR.map(([ad], i) => metin(`${harf(i)}1`, ad, 1)).join("")}</row>`]
  const baglar: string[] = []
  l.satirlar.forEach((s, i) => {
    const r = i + 2
    const gun = s.tarih ? Date.parse(s.tarih) / 86400_000 + 25569 : NaN
    const tarih = Number.isFinite(gun) ? gun : ""
    // SUTUNLAR ile aynı sıra: [değer, biçim]
    const h: [string | number, number][] = [[s.no, 5], [s.sirket, 2], [s.baslik, 3], [s.yer, 2], [s.dil, 2], [s.neden, 2], [s.dikkat, 2], [tarih, 4], [s.site, 2], [s.url, 3]]
    satirlar.push(`<row r="${r}">${h.map(([d, b], k) => typeof d === "number" ? `<c r="${harf(k)}${r}" s="${b}"><v>${d}</v></c>` : metin(`${harf(k)}${r}`, d, b)).join("")}</row>`)
    baglar.push(`C${r}`, `J${r}`)
  })
  const son = l.satirlar.length + 1
  l.ozet.forEach((m, i) => satirlar.push(`<row r="${son + 2 + i}">${metin(`B${son + 2 + i}`, m, 0)}</row>`))

  const kenar = '<border><left/><right/><top/><bottom style="thin"><color rgb="FFD9D9D9"/></bottom><diagonal/></border>'
  const bicim = (font: number, dolgu: number, kenarlik: number, sayi: number, yatay = "") =>
    `<xf numFmtId="${sayi}" fontId="${font}" fillId="${dolgu}" borderId="${kenarlik}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${yatay}vertical="top" wrapText="1"/></xf>`
  return zip([
    [
      "[Content_Types].xml",
      `${BAS}<Types xmlns="${PAKET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ],
    ["_rels/.rels", `${BAS}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${BAGLAR}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `${BAS}<workbook xmlns="${ANA}" xmlns:r="${BAGLAR}"><sheets><sheet name="İlanlar" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    [
      "xl/_rels/workbook.xml.rels",
      `${BAS}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${BAGLAR}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${BAGLAR}/styles" Target="styles.xml"/></Relationships>`,
    ],
    [
      "xl/styles.xml",
      `${BAS}<styleSheet xmlns="${ANA}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/></numFmts>` +
      '<fonts count="3"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/><family val="2"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${kenar}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${bicim(1, 2, 0, 0)}${bicim(0, 0, 1, 0)}${bicim(2, 0, 1, 0)}${bicim(0, 0, 1, 164, 'horizontal="left" ')}${bicim(0, 0, 1, 0, 'horizontal="center" ')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
    ],
    [
      "xl/worksheets/sheet1.xml",
      `${BAS}<worksheet xmlns="${ANA}" xmlns:r="${BAGLAR}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
      '<sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
      `<cols>${SUTUNLAR.map(([, g], i) => `<col min="${i + 1}" max="${i + 1}" width="${g}" customWidth="1"/>`).join("")}</cols>` +
      `<sheetData>${satirlar.join("")}</sheetData><autoFilter ref="A1:${harf(SUTUNLAR.length - 1)}${son}"/>` +
      `<hyperlinks>${baglar.map((y, i) => `<hyperlink ref="${y}" r:id="rId${i + 1}"/>`).join("")}</hyperlinks>` +
      '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>',
    ],
    [
      "xl/worksheets/_rels/sheet1.xml.rels",
      `${BAS}<Relationships xmlns="${PAKET}/relationships">${baglar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${BAGLAR}/hyperlink" Target="${xml(l.satirlar[i >> 1].url)}" TargetMode="External"/>`).join("")}</Relationships>`,
    ],
  ])
}

// --------------------------------------------------------------------------- PDF

/** Bilgisayardaki Arial'den harf genişliklerini okur. PDF'in hazır yazı tiplerinde ğ, ş, ı, İ her yerde çıkmaz. */
class YaziTipi {
  private v: DataView
  private tablo: Record<string, number> = {}
  private harfler = new Map<number, number>()
  readonly kullanilan = new Map<number, string>()
  readonly birim: number
  private genislikSayisi: number
  constructor(readonly veri: Uint8Array) {
    this.v = new DataView(veri.buffer, veri.byteOffset, veri.byteLength)
    const u16 = (i: number) => this.v.getUint16(i)
    for (let i = 0; i < u16(4); i++) {
      const y = 12 + i * 16
      this.tablo[String.fromCharCode(...veri.subarray(y, y + 4))] = this.v.getUint32(y + 8)
    }
    this.birim = u16(this.tablo.head + 18)
    this.genislikSayisi = u16(this.tablo.hhea + 34)
    const c = this.tablo.cmap
    for (let i = 0; i < u16(c + 2); i++) {
      const alt = c + this.v.getUint32(c + 4 + i * 8 + 4)
      if (u16(c + 4 + i * 8) !== 3 || u16(c + 4 + i * 8 + 2) !== 1 || u16(alt) !== 4) continue
      const n = u16(alt + 6) / 2
      for (let k = 0; k < n; k++) {
        const son = u16(alt + 14 + k * 2)
        const ilk = u16(alt + 16 + (n + k) * 2)
        const fark = u16(alt + 16 + (2 * n + k) * 2)
        const y = alt + 16 + (3 * n + k) * 2
        for (let h = ilk; h <= son && h < 0xffff; h++) {
          let g = u16(y) === 0 ? h : u16(y + u16(y) + (h - ilk) * 2)
          if (g !== 0) g = (g + fark) & 0xffff
          if (g !== 0) this.harfler.set(h, g)
        }
      }
    }
    if (!this.harfler.size) throw new Error("yazı tipi okunamadı")
  }
  isaretli(tablo: string, yer: number) {
    return this.v.getInt16(this.tablo[tablo] + yer)
  }
  /** Yazı tipinde olmayan işaretleri (emoji gibi) atar. */
  temiz(m: string): string {
    return [...m.normalize("NFC")].filter((h) => this.harfler.has(h.codePointAt(0)!)).join("").replace(/ +/g, " ").trim()
  }
  genislik(g: number) {
    return (this.v.getUint16(this.tablo.hmtx + Math.min(g, this.genislikSayisi - 1) * 4) * 1000) / this.birim
  }
  olc(m: string, boy: number) {
    let t = 0
    for (const h of m) t += this.genislik(this.harfler.get(h.codePointAt(0)!) ?? 0)
    return (t * boy) / 1000
  }
  onalti(m: string) {
    return [...m].map((h) => {
      const g = this.harfler.get(h.codePointAt(0)!) ?? 0
      this.kullanilan.set(g, h)
      return g.toString(16).padStart(4, "0")
    }).join("")
  }
  bol(m: string, boy: number, en: number): string[] {
    const s: string[] = []
    let a = ""
    for (let k of this.temiz(m).split(" ")) {
      if (a && this.olc(`${a} ${k}`, boy) <= en) {
        a += ` ${k}`
        continue
      }
      if (a) s.push(a)
      // Bağlantı gibi tek satıra sığmayan kelimeler harf harf bölünür.
      while (this.olc(k, boy) > en) {
        let n = k.length
        while (n > 1 && this.olc(k.slice(0, n), boy) > en) n--
        s.push(k.slice(0, n))
        k = k.slice(n)
      }
      a = k
    }
    if (a) s.push(a)
    return s
  }
}

export function pdf(l: Liste, duz: Uint8Array, kalin: Uint8Array): Uint8Array {
  const F = [new YaziTipi(duz), new YaziTipi(kalin)]
  const EN = 595
  const BOY = 842
  const KENAR = 48
  const KOYU = "0.12 0.14 0.18"
  const GRI = "0.4 0.43 0.48"
  const MAVI = "0.02 0.39 0.76"

  interface Yazi { m: string; f: 0 | 1; boy: number; renk: string; x: number; url?: string; once: number }
  const sayfalar: { cizim: string[]; baglar: string[] }[] = []
  let y = 0
  const yeniSayfa = () => {
    sayfalar.push({ cizim: [], baglar: [] })
    y = BOY - KENAR
  }
  yeniSayfa()
  const kaynak = (u: string) => `(${u.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7e]/g, encodeURIComponent)})`
  /** Bir ilanın satırları sayfa sonunda bölünmez. */
  const blok = (yazilar: Yazi[]) => {
    const satirlar = yazilar.flatMap((a) => F[a.f].bol(a.m, a.boy, EN - KENAR - a.x).map((m, i) => ({ ...a, m, once: i === 0 ? a.once : 0 })))
    const boy = satirlar.reduce((n, s) => n + s.once + s.boy * 1.35, 0)
    if (y - boy < KENAR && y < BOY - KENAR) yeniSayfa()
    const p = sayfalar.at(-1)!
    for (const s of satirlar) {
      y -= s.once + s.boy * 1.35
      p.cizim.push(`BT /F${s.f} ${s.boy} Tf ${s.renk} rg ${s.x} ${y.toFixed(1)} Td <${F[s.f].onalti(s.m)}> Tj ET`)
      if (s.url) {
        const son = s.x + F[s.f].olc(s.m, s.boy)
        p.baglar.push(`<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${s.x} ${(y - s.boy * 0.25).toFixed(1)} ${son.toFixed(1)} ${(y + s.boy).toFixed(1)}]/A<</S/URI/URI${kaynak(s.url)}>>>>`)
      }
    }
  }

  blok([
    { m: l.baslik, f: 1, boy: 18, renk: KOYU, x: KENAR, once: 0 },
    ...l.ozet.map((m, i): Yazi => ({ m, f: 0, boy: 10, renk: GRI, x: KENAR, once: i ? 2 : 6 })),
  ])
  for (const s of l.satirlar) {
    const x = KENAR + 24
    const alt = [s.sirket, s.yer, s.site, s.tarih?.split("-").reverse().join(".")].filter(Boolean).join("  ·  ")
    const once = y
    const sayfa = sayfalar.length
    blok([
      { m: s.baslik, f: 1, boy: 12, renk: MAVI, x, url: s.url, once: 18 },
      { m: alt, f: 0, boy: 9.5, renk: GRI, x, once: 1 },
      { m: `Dil şartı: ${s.dil}`, f: 0, boy: 10.5, renk: KOYU, x, once: 4 },
      { m: `Neden uygun: ${s.neden}`, f: 0, boy: 10.5, renk: KOYU, x, once: 2 },
      { m: `Dikkat: ${s.dikkat}`, f: 0, boy: 10.5, renk: KOYU, x, once: 2 },
      { m: s.url, f: 0, boy: 8.5, renk: MAVI, x, url: s.url, once: 3 },
    ])
    const tepe = sayfalar.length === sayfa ? once : BOY - KENAR
    sayfalar.at(-1)!.cizim.push(`BT /F1 12 Tf ${KOYU} rg ${KENAR} ${(tepe - 18 - 12 * 1.35).toFixed(1)} Td <${F[1].onalti(`${s.no}.`)}> Tj ET`)
  }
  sayfalar.forEach((p, i) => {
    const m = `${i + 1} / ${sayfalar.length}`
    p.cizim.push(`BT /F0 8.5 Tf ${GRI} rg ${(EN - KENAR - F[0].olc(m, 8.5)).toFixed(1)} 26 Td <${F[0].onalti(m)}> Tj ET`)
  })

  const nesneler: Uint8Array[] = []
  const ekle = (m: string | Uint8Array) => nesneler.push(typeof m === "string" ? kodla(m) : m)
  const akis = (v: Uint8Array, ek = "") => {
    const s = new Uint8Array(deflateSync(v))
    return ekle(birlestir([kodla(`<</Length ${s.length}/Filter/FlateDecode${ek}>>\nstream\n`), s, kodla("\nendstream")]))
  }
  const utf16 = (m: string) => Array.from(m, (_, i) => m.charCodeAt(i).toString(16).padStart(4, "0")).join("")
  const ILK_SAYFA = 3
  const ilkYazi = ILK_SAYFA + sayfalar.length * 2
  ekle(`<</Type/Catalog/Pages 2 0 R/Lang(tr)>>`)
  ekle(`<</Type/Pages/Count ${sayfalar.length}/Kids[${sayfalar.map((_, i) => `${ILK_SAYFA + i * 2} 0 R`).join(" ")}]>>`)
  sayfalar.forEach((p, i) => {
    ekle(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${EN} ${BOY}]/Resources<</Font<</F0 ${ilkYazi} 0 R/F1 ${ilkYazi + 5} 0 R>>>>/Contents ${ILK_SAYFA + i * 2 + 1} 0 R/Annots[${p.baglar.join("")}]>>`)
    akis(kodla(p.cizim.join("\n")))
  })
  F.forEach((f, i) => {
    const n = ilkYazi + i * 5
    const ad = i ? "Arial-BoldMT" : "ArialMT"
    const k = (d: number) => Math.round((d * 1000) / f.birim)
    const harfler = [...f.kullanilan].filter(([g]) => g).sort((a, b) => a[0] - b[0])
    const ust = k(f.isaretli("hhea", 4))
    ekle(`<</Type/Font/Subtype/Type0/BaseFont/${ad}/Encoding/Identity-H/DescendantFonts[${n + 1} 0 R]/ToUnicode ${n + 4} 0 R>>`)
    ekle(`<</Type/Font/Subtype/CIDFontType2/BaseFont/${ad}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/FontDescriptor ${n + 2} 0 R/CIDToGIDMap/Identity/W[${harfler.map(([g]) => `${g}[${Math.round(f.genislik(g))}]`).join("")}]>>`)
    ekle(`<</Type/FontDescriptor/FontName/${ad}/Flags 32/FontBBox[${[36, 38, 40, 42].map((b) => k(f.isaretli("head", b))).join(" ")}]/ItalicAngle 0/Ascent ${ust}/Descent ${k(f.isaretli("hhea", 6))}/CapHeight ${Math.min(ust, 716)}/StemV ${i ? 140 : 80}/FontFile2 ${n + 3} 0 R>>`)
    akis(f.veri, `/Length1 ${f.veri.length}`)
    const parca: string[] = []
    for (let j = 0; j < harfler.length; j += 100) {
      const d = harfler.slice(j, j + 100)
      parca.push(`${d.length} beginbfchar\n${d.map(([g, h]) => `<${g.toString(16).padStart(4, "0")}> <${utf16(h)}>`).join("\n")}\nendbfchar`)
    }
    akis(kodla(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def\n/CMapName/Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${parca.join("\n")}\nendcmap\nCMapName currentdict/CMap defineresource pop\nend\nend`))
  })
  ekle(`<</Title<feff${utf16(l.baslik)}>>>`)

  const parcalar = [birlestir([kodla("%PDF-1.7\n%"), new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a])])]
  let yer = parcalar[0].length
  const yerler = nesneler.map((n, i) => {
    const p = birlestir([kodla(`${i + 1} 0 obj\n`), n, kodla("\nendobj\n")])
    parcalar.push(p)
    yer += p.length
    return yer - p.length
  })
  parcalar.push(kodla(`xref\n0 ${nesneler.length + 1}\n0000000000 65535 f \n${yerler.map((k) => `${String(k).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${nesneler.length + 1}/Root 1 0 R/Info ${nesneler.length} 0 R>>\nstartxref\n${yer}\n%%EOF\n`))
  return birlestir(parcalar)
}
