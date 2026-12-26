// Sonuç listesini kullanıcının saklayabileceği bir dosyaya çevirir: Excel ya da PDF.
import { GRI, KOYU, MAVI, Pdf, type Yazi } from "./pdf.ts"
import { BAGLAR, BAS, PAKET, xml, zip } from "./zip.ts"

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
  const ANA = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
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

export function pdf(l: Liste, yaziTipi: [Uint8Array, Uint8Array]): Uint8Array {
  const p = new Pdf(yaziTipi)
  p.blok([
    { m: l.baslik, f: 1, boy: 18, renk: KOYU, x: p.kenar, once: 0 },
    ...l.ozet.map((m, i): Yazi => ({ m, f: 0, boy: 10, renk: GRI, x: p.kenar, once: i ? 2 : 6 })),
  ])
  for (const s of l.satirlar) {
    const x = p.kenar + 24
    const alt = [s.sirket, s.yer, s.site, s.tarih?.split("-").reverse().join(".")].filter(Boolean).join("  ·  ")
    p.blok([
      { m: s.baslik, f: 1, boy: 12, renk: MAVI, x, url: s.url, once: 18, on: { m: `${s.no}.`, x: p.kenar } },
      { m: alt, f: 0, boy: 9.5, renk: GRI, x, once: 1 },
      { m: `Dil şartı: ${s.dil}`, f: 0, boy: 10.5, renk: KOYU, x, once: 4 },
      { m: `Neden uygun: ${s.neden}`, f: 0, boy: 10.5, renk: KOYU, x, once: 2 },
      { m: `Dikkat: ${s.dikkat}`, f: 0, boy: 10.5, renk: KOYU, x, once: 2 },
      { m: s.url, f: 0, boy: 8.5, renk: MAVI, x, url: s.url, once: 3 },
    ])
  }
  return p.bitir(l.baslik, "tr")
}
