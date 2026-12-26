// PDF yazar. Hazır kütüphane kullanılmaz: metin, sağa yaslı tarih, madde işareti, çizgi ve bağlantı yeter.
import { deflateSync } from "node:zlib"
import { birlestir, kodla } from "./zip.ts"

export const KOYU = "0.12 0.14 0.18"
export const GRI = "0.4 0.43 0.48"
export const MAVI = "0.02 0.39 0.76"
const EN = 595
const BOY = 842
const ARALIK = 1.35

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

export interface Yazi {
  m: string
  /** 0 düz, 1 kalın */
  f: 0 | 1
  boy: number
  renk: string
  x: number
  /** Üstündeki boşluk */
  once: number
  url?: string
  /** Satırın yalnızca bir bölümü bağlantıysa: metni ve adresi */
  baglar?: { m: string; url: string }[]
  /** İlk satırın önündeki numara ya da madde işareti */
  on?: { m: string; x: number }
  /** İlk satırın sağına yaslanan metin (tarih) */
  sag?: string
  /** Altına ince çizgi */
  cizgi?: boolean
}

export class Pdf {
  private F: [YaziTipi, YaziTipi]
  private sayfalar: { cizim: string[]; baglar: string[] }[] = []
  private y = 0
  constructor([duz, kalin]: [Uint8Array, Uint8Array], readonly kenar = 48) {
    this.F = [new YaziTipi(duz), new YaziTipi(kalin)]
    this.yeniSayfa()
  }
  get sayfaSayisi() {
    return this.sayfalar.length
  }
  private yeniSayfa() {
    this.sayfalar.push({ cizim: [], baglar: [] })
    this.y = BOY - this.kenar
  }
  private ciz(m: string, f: 0 | 1, boy: number, renk: string, x: number, y: number) {
    this.sayfalar.at(-1)!.cizim.push(`BT /F${f} ${boy} Tf ${renk} rg ${x.toFixed(1)} ${y.toFixed(1)} Td <${this.F[f].onalti(m)}> Tj ET`)
  }

  /** Bir bloktaki satırlar sayfa sonunda birbirinden ayrılmaz. */
  blok(yazilar: Yazi[]) {
    const { F, kenar } = this
    const satirlar = yazilar.flatMap((a) => {
      const sag = a.sag ? F[0].temiz(a.sag) : ""
      const en = EN - kenar - a.x - (sag ? F[0].olc(sag, a.boy) + 12 : 0)
      const p = F[a.f].bol(a.m, a.boy, en)
      return p.map((m, i) => ({ ...a, m, sag: i === 0 ? sag : "", on: i === 0 ? a.on : undefined, once: i === 0 ? a.once : 0, cizgi: a.cizgi && i === p.length - 1 }))
    })
    const boy = satirlar.reduce((n, s) => n + s.once + s.boy * ARALIK, 0)
    if (this.y - boy < kenar && this.y < BOY - kenar) this.yeniSayfa()
    for (const s of satirlar) {
      if (this.y - s.once - s.boy * ARALIK < kenar) this.yeniSayfa()
      this.y -= s.once + s.boy * ARALIK
      const { y } = this
      const sayfa = this.sayfalar.at(-1)!
      this.ciz(s.m, s.f, s.boy, s.renk, s.x, y)
      if (s.on) this.ciz(s.on.m, s.f, s.boy, KOYU, s.on.x, y)
      if (s.sag) this.ciz(s.sag, 0, s.boy, GRI, EN - kenar - F[0].olc(s.sag, s.boy), y)
      if (s.cizgi) sayfa.cizim.push(`0.75 0.78 0.82 RG 0.6 w ${s.x} ${(y - 4).toFixed(1)} m ${EN - kenar} ${(y - 4).toFixed(1)} l S`)
      for (const b of s.url ? [{ m: s.m, url: s.url }] : s.baglar ?? []) {
        const yer = s.m.indexOf(b.m)
        if (yer === -1) continue
        const x = s.x + F[s.f].olc(s.m.slice(0, yer), s.boy)
        const url = b.url.replace(/[\\()]/g, "\\$&").replace(/[^\x20-\x7e]/g, encodeURIComponent)
        sayfa.baglar.push(`<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${x.toFixed(1)} ${(y - s.boy * 0.25).toFixed(1)} ${(x + F[s.f].olc(b.m, s.boy)).toFixed(1)} ${(y + s.boy).toFixed(1)}]/A<</S/URI/URI(${url})>>>>`)
      }
    }
  }

  bitir(baslik: string, dil: string, numara = true): Uint8Array {
    const { F, kenar } = this
    if (numara) {
      this.sayfalar.forEach((p, i) => {
        const m = `${i + 1} / ${this.sayfalar.length}`
        p.cizim.push(`BT /F0 8.5 Tf ${GRI} rg ${(EN - kenar - F[0].olc(m, 8.5)).toFixed(1)} 26 Td <${F[0].onalti(m)}> Tj ET`)
      })
    }

    const nesneler: Uint8Array[] = []
    const ekle = (m: string | Uint8Array) => nesneler.push(typeof m === "string" ? kodla(m) : m)
    const akis = (v: Uint8Array, ek = "") => {
      const s = new Uint8Array(deflateSync(v))
      return ekle(birlestir([kodla(`<</Length ${s.length}/Filter/FlateDecode${ek}>>\nstream\n`), s, kodla("\nendstream")]))
    }
    const utf16 = (m: string) => Array.from(m, (_, i) => m.charCodeAt(i).toString(16).padStart(4, "0")).join("")
    const ILK_SAYFA = 3
    const ilkYazi = ILK_SAYFA + this.sayfalar.length * 2
    ekle(`<</Type/Catalog/Pages 2 0 R/Lang(${dil})>>`)
    ekle(`<</Type/Pages/Count ${this.sayfalar.length}/Kids[${this.sayfalar.map((_, i) => `${ILK_SAYFA + i * 2} 0 R`).join(" ")}]>>`)
    this.sayfalar.forEach((p, i) => {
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
    ekle(`<</Title<feff${utf16(baslik)}>>>`)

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
}
