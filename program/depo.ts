// Bilgisayardaki kayıtlar: hangi ilan görüldü, okundu, gösterildi. Hepsi veri/ klasöründe durur.
import type { Site } from "./sinir.ts"

export type Durum =
  | "yeni" // aramada çıktı, metni henüz seçilmedi
  | "okundu" // metni alındı, Claude henüz değerlendirmedi
  | "gosterildi" // değerlendirildi, bir daha gelmez
  | "elendi" // başlığa bakılıp elendi
  | "kopya" // aynı şirketin aynı başlıklı ilanı zaten var
  | "kapali" // yayından kalkmış
  | "okunamadi"

export interface Ilan {
  id: string
  site: Site
  /** Sitenin kendi numarası */
  kimlik: string
  baslik: string
  sirket: string | null
  yer: string | null
  digerYerler?: string[]
  tarih: string | null
  url: string
  /** Arbeitsagentur'daki kısa özetin tam metninin durduğu ortak site */
  ortakUrl?: string
  ilkGorulme: string
  durum: Durum
  asil?: string
}

export interface Kayit {
  ilanlar: Record<string, Ilan>
  /** Son tamamlanan arama: "site|kelime|yer" -> zaman */
  sonTarama: Record<string, string>
}

const GUN = 86400_000

export class Depo {
  readonly kayit: Kayit
  constructor(readonly klasor: string, private simdi: () => Date) {
    Deno.mkdirSync(`${klasor}/metinler`, { recursive: true })
    const ham = this.oku("ilanlar.json")
    this.kayit = ham === null ? { ilanlar: {}, sonTarama: {} } : JSON.parse(ham)
  }

  oku(ad: string): string | null {
    try {
      return Deno.readTextFileSync(`${this.klasor}/${ad}`)
    } catch (e) {
      if (e instanceof Deno.errors.NotFound) return null
      throw e
    }
  }

  /** Yarım dosya kalmasın diye önce yanına yazar, sonra yerine koyar. */
  yaz(ad: string, metin: string) {
    const gecici = `${this.klasor}/${ad}.yeni`
    Deno.writeTextFileSync(gecici, metin)
    Deno.renameSync(gecici, `${this.klasor}/${ad}`)
  }

  kaydet() {
    this.yaz("ilanlar.json", JSON.stringify(this.kayit, null, 1))
  }

  metinYaz(id: string, metin: string) {
    this.yaz(`metinler/${id}.txt`, metin)
  }

  metinOku(id: string): string | null {
    return this.oku(`metinler/${id}.txt`)
  }

  olanlar(durum: Durum): Ilan[] {
    return Object.values(this.kayit.ilanlar)
      .filter((i) => i.durum === durum)
      .sort((a, b) => (b.tarih ?? "").localeCompare(a.tarih ?? ""))
  }

  /** Yeni ilanı ekler. Daha önce görüldüyse false. */
  ekle(i: Omit<Ilan, "ilkGorulme" | "durum">): boolean {
    if (Object.hasOwn(this.kayit.ilanlar, i.id)) return false
    this.kayit.ilanlar[i.id] = { ...i, ilkGorulme: this.simdi().toISOString(), durum: "yeni" }
    return true
  }

  /**
   * Aynı şirketin aynı başlıklı ilanlarından birini bırakır. Metni zaten elimizde olan ya da
   * LinkedIn dışından okunabilen kopya seçilir; böylece LinkedIn isteği harcanmaz.
   */
  kopyalariAyir(): number {
    const sira = (i: Ilan) =>
      i.durum !== "yeni" ? 0 : i.site === "arbeitnow" ? 1 : i.site === "linkedin" ? 3 : i.ortakUrl ? 4 : 2
    const gruplar = new Map<string, Ilan[]>()
    const sinir = this.simdi().getTime() - 60 * GUN
    for (const i of Object.values(this.kayit.ilanlar)) {
      if (i.durum === "kopya" || i.durum === "kapali" || i.durum === "okunamadi") continue
      if (Date.parse(i.ilkGorulme) < sinir) continue
      const a = anahtar(i)
      if (a) gruplar.set(a, [...(gruplar.get(a) ?? []), i])
    }
    let n = 0
    for (const grup of gruplar.values()) {
      const [asil, ...diger] = grup.sort((a, b) => sira(a) - sira(b))
      for (const k of diger) {
        if (k.durum !== "yeni") continue
        k.durum = "kopya"
        k.asil = asil.id
        n++
        if (k.yer && k.yer !== asil.yer && !(asil.digerYerler ?? []).includes(k.yer)) {
          asil.digerYerler = [...(asil.digerYerler ?? []), k.yer]
        }
      }
    }
    return n
  }

  /** 90 günden eski kayıtları ve metinlerini siler. */
  eskileriSil() {
    const sinir = this.simdi().getTime() - 90 * GUN
    for (const [id, i] of Object.entries(this.kayit.ilanlar)) {
      if (Date.parse(i.ilkGorulme) >= sinir) continue
      delete this.kayit.ilanlar[id]
      try {
        Deno.removeSync(`${this.klasor}/metinler/${id}.txt`)
      } catch (e) {
        if (!(e instanceof Deno.errors.NotFound)) throw e
      }
    }
  }
}

export function anahtar(i: Pick<Ilan, "sirket" | "baslik">): string | null {
  if (!i.sirket) return null
  const sade = (m: string) => m.toLowerCase().replace(/\([^)]*\)/g, "").replace(/[^\p{L}\p{N}]+/gu, "")
  return `${sade(i.sirket).slice(0, 14)}|${sade(i.baslik)}`
}
