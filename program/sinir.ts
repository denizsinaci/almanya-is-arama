// Bütün internet istekleri buradan geçer. Sınırlar burada, yani Claude'un talimatında değil programın içinde.
//
// Kurallar:
// - İstekler site başına sırayla gider, aralarında bekleme olur.
// - Her istek gönderilmeden ÖNCE sayaca yazılır. Program yarıda kesilse de sayılır.
// - Site "dur" derse (429, 403, 401, 999, giriş sayfası) o site o gün bir daha aranmaz. Yeniden denenmez.
// - Aynı takvim gününde VEYA son 12 saatte gönderilen istekler sayılır. Böylece gece yarısı iki tur üst üste gelmez.

export type Site = "linkedin" | "arbeitsagentur" | "arbeitnow"
export type Tur = "arama" | "metin"

export interface SiteSiniri {
  toplam: number
  arama: number
  metin: number
  beklemeMs: number
}

export const SINIRLAR: Record<Site, SiteSiniri> = {
  linkedin: { toplam: 30, arama: 6, metin: 20, beklemeMs: 2000 },
  arbeitsagentur: { toplam: 30, arama: 6, metin: 20, beklemeMs: 1000 },
  // Arbeitnow metni arama cevabında gönderir, ayrıca metin isteği gerekmez.
  arbeitnow: { toplam: 5, arama: 5, metin: 0, beklemeMs: 1000 },
}

export const SITE_ADI: Record<Site, string> = {
  linkedin: "LinkedIn",
  arbeitsagentur: "Arbeitsagentur",
  arbeitnow: "Arbeitnow",
}

const SUNUCU: Record<Site, string> = {
  linkedin: "www.linkedin.com",
  arbeitsagentur: "rest.arbeitsagentur.de",
  arbeitnow: "www.arbeitnow.com",
}

const PENCERE_MS = 12 * 3600 * 1000
const DUR_KODLARI = new Set([401, 403, 429, 999])

interface SiteSayaci {
  istekler: { zaman: string; tur: Tur }[]
  durdu: { zaman: string; sebep: string } | null
}
export type Sayac = Record<Site, SiteSayaci>

/** Site aramayı durdurdu ya da günlük sınır doldu: bu site bugünlük bitti. */
export class SiteBitti extends Error {
  constructor(public site: Site, message: string) {
    super(message)
  }
}

export interface Ortam {
  fetch: typeof fetch
  simdi: () => Date
  bekle: (ms: number) => Promise<void>
  sayacOku: () => string | null
  sayacYaz: (metin: string) => void
}

function bosSayac(): Sayac {
  const bos = (): SiteSayaci => ({ istekler: [], durdu: null })
  return { linkedin: bos(), arbeitsagentur: bos(), arbeitnow: bos() }
}

function ayniGun(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export class Istekci {
  private sayac: Sayac
  private sonIstek: Partial<Record<Site, number>> = {}

  constructor(private ortam: Ortam) {
    const ham = ortam.sayacOku()
    if (ham === null) {
      this.sayac = bosSayac()
      return
    }
    // Okunamayan sayaç "sıfır istek" sayılmaz; sınırı bilmeden istek gönderilmez.
    try {
      const s = JSON.parse(ham) as Sayac
      for (const site of Object.keys(SINIRLAR) as Site[]) {
        if (!Array.isArray(s[site].istekler)) throw new Error("istekler listesi yok")
        for (const i of s[site].istekler) if (Number.isNaN(Date.parse(i.zaman))) throw new Error("bozuk tarih")
        if (s[site].durdu && Number.isNaN(Date.parse(s[site].durdu.zaman))) throw new Error("bozuk tarih")
      }
      this.sayac = s
    } catch (e) {
      throw new Error(
        `veri/sayac.json okunamadı (${(e as Error).message}). Günlük sınır bilinmeden arama yapılmaz. ` +
          "Kullanıcı bu dosyayı silip yarın yeniden arayabilir.",
      )
    }
  }

  private gecerli(zaman: string): boolean {
    const z = new Date(zaman)
    const s = this.ortam.simdi()
    return ayniGun(z, s) || Math.abs(s.getTime() - z.getTime()) < PENCERE_MS
  }

  private sayilan(site: Site, tur?: Tur): number {
    return this.sayac[site].istekler.filter((i) => (!tur || i.tur === tur) && this.gecerli(i.zaman)).length
  }

  /** Bu türden kaç istek daha gönderilebilir? Site durduysa 0. */
  kalan(site: Site, tur: Tur): number {
    if (this.durma(site)) return 0
    const s = SINIRLAR[site]
    return Math.max(0, Math.min(s[tur] - this.sayilan(site, tur), s.toplam - this.sayilan(site)))
  }

  /** Site bugün "dur" dediyse sebebi, yoksa null. */
  durma(site: Site): string | null {
    const d = this.sayac[site].durdu
    return d && this.gecerli(d.zaman) ? d.sebep : null
  }

  ozet(site: Site) {
    return {
      gonderilen: this.sayilan(site),
      sinir: SINIRLAR[site].toplam,
      kalanArama: this.kalan(site, "arama"),
      kalanMetin: this.kalan(site, "metin"),
      durdu: this.durma(site),
    }
  }

  private kaydet() {
    // Eski kayıtlar iki gün sonra silinir.
    const sinir = this.ortam.simdi().getTime() - 48 * 3600 * 1000
    for (const site of Object.keys(this.sayac) as Site[]) {
      this.sayac[site].istekler = this.sayac[site].istekler.filter((i) => Date.parse(i.zaman) > sinir)
    }
    this.ortam.sayacYaz(JSON.stringify(this.sayac, null, 1))
  }

  /** Siteyi bugünlük kapatır ve bunu dosyaya yazar. */
  durdur(site: Site, sebep: string): SiteBitti {
    this.sayac[site].durdu = { zaman: this.ortam.simdi().toISOString(), sebep }
    this.kaydet()
    return new SiteBitti(site, `${SITE_ADI[site]} bugünlük bitti: ${sebep}`)
  }

  /**
   * Tek bir GET isteği. İlan yoksa (404, 410) null döner. Hiçbir hata yeniden denenmez.
   * Aynı site için aynı anda iki kez çağrılmaz; çağıran kod sırayla ilerler.
   */
  async al(site: Site, tur: Tur, url: string, basliklar: Record<string, string> = {}): Promise<Response | null> {
    const u = new URL(url)
    if (u.protocol !== "https:" || u.hostname !== SUNUCU[site] || u.username || u.password || u.port) {
      throw new Error(`izin verilmeyen adres: ${u.origin}`)
    }
    const sebep = this.durma(site)
    if (sebep) throw new SiteBitti(site, `${SITE_ADI[site]} bugünlük bitti: ${sebep}`)
    if (this.kalan(site, tur) <= 0) throw new SiteBitti(site, `${SITE_ADI[site]}: günlük sınır doldu`)

    // Önceki istek başka bir komutta gönderilmiş olabilir, o yüzden dosyadaki son kayda da bakılır.
    const once = this.sonIstek[site] ?? Date.parse(this.sayac[site].istekler.at(-1)?.zaman ?? "")
    if (!Number.isNaN(once)) {
      const kalan = SINIRLAR[site].beklemeMs - (this.ortam.simdi().getTime() - once)
      if (kalan > 0) await this.ortam.bekle(kalan)
    }

    this.sayac[site].istekler.push({ zaman: this.ortam.simdi().toISOString(), tur })
    this.kaydet()
    let cevap: Response
    try {
      cevap = await this.ortam.fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; almanya-is-arama/1.0)", ...basliklar },
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      })
    } finally {
      this.sonIstek[site] = this.ortam.simdi().getTime()
    }

    if (DUR_KODLARI.has(cevap.status)) {
      await cevap.body?.cancel()
      throw this.durdur(site, `site ${cevap.status} uyarısı verdi`)
    }
    if (cevap.status >= 300 && cevap.status < 400) {
      await cevap.body?.cancel()
      const hedef = cevap.headers.get("location") ?? ""
      if (/authwall|login|signup|checkpoint|captcha|challenge/i.test(hedef)) {
        throw this.durdur(site, "site giriş sayfasına yönlendirdi")
      }
      return null
    }
    if (cevap.status === 404 || cevap.status === 410) {
      await cevap.body?.cancel()
      return null
    }
    if (!cevap.ok) {
      await cevap.body?.cancel()
      throw new Error(`${SITE_ADI[site]} hata verdi: ${cevap.status}`)
    }
    return cevap
  }
}
