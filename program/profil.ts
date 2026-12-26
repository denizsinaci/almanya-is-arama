// Kullanıcının profili: veri/profil.json. Claude CV'den doldurur, program arama yapmadan önce denetler.

export interface Profil {
  ozet: string
  meslek: string
  deneyimYili: number
  beceriler: string[]
  diller: Record<string, string>
  /** Kullanıcının kendi cevabı. CV'deki isimden ya da ülkeden tahmin edilmez. */
  calismaIzni: string
  /** Yalnızca korunan mesleklerde (sağlık, öğretmenlik gibi): diplomanın Almanya'da tanınma durumu */
  diplomaDurumu?: string
  /** Yazılmamışsa "is" */
  aranan?: "is" | "ausbildung"
  /** Kiralık işçi şirketlerinin ilanları da aransın mı? Yazılmamışsa hayır. */
  zeitarbeit?: boolean
  yer: {
    /** Kullanıcının söylediği gibi: "tüm Almanya", "Münih ve çevresi" */
    aciklama: string
    linkedin: string
    /** Almanca şehir adı ya da posta kodu; tüm Almanya için null */
    arbeitsagentur: string | null
    yaricapKm: number
  }
  izinler: { linkedin: boolean; arbeitsagentur: boolean }
  aramalar: {
    linkedin: string[]
    arbeitsagentur: string[]
    /** İlan başlığında aranan kelimeler */
    baslikKelimeleri: string[]
  }
}

/** Sorunları Türkçe listeler. Boş liste: profil kullanılabilir. */
export function profilSorunlari(p: unknown): string[] {
  const s: string[] = []
  const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v)
  if (!nesne(p)) return ["profil bir JSON nesnesi olmalı"]
  const metin = (v: unknown) => typeof v === "string" && v.trim() !== ""
  const metinler = (v: unknown) => Array.isArray(v) && v.every(metin)

  for (const alan of ["ozet", "meslek", "calismaIzni"]) if (!metin(p[alan])) s.push(`${alan}: boş olmayan metin olmalı`)
  if (typeof p.deneyimYili !== "number" || p.deneyimYili < 0) s.push("deneyimYili: sayı olmalı")
  if (!metinler(p.beceriler)) s.push("beceriler: metin listesi olmalı")
  if (!nesne(p.diller) || !Object.values(p.diller).every(metin)) s.push('diller: {"İngilizce": "C1"} biçiminde olmalı')
  else {
    const adlar = Object.keys(p.diller)
    for (const dil of ["İngilizce", "Almanca"]) if (!adlar.includes(dil)) s.push(`diller: ${dil} seviyesi yok (bilmiyorsa "yok" yaz)`)
  }
  if (p.diplomaDurumu !== undefined && !metin(p.diplomaDurumu)) s.push("diplomaDurumu: boş olmayan metin olmalı; gerekmiyorsa hiç yazma")
  if (p.aranan !== undefined && p.aranan !== "is" && p.aranan !== "ausbildung") s.push('aranan: "is" ya da "ausbildung" olmalı')
  if (p.zeitarbeit !== undefined && typeof p.zeitarbeit !== "boolean") s.push("zeitarbeit: true ya da false olmalı")

  const yer = p.yer
  if (!nesne(yer)) s.push("yer: nesne olmalı")
  else {
    if (!metin(yer.aciklama)) s.push("yer.aciklama: metin olmalı")
    if (!metin(yer.linkedin)) s.push('yer.linkedin: metin olmalı, örneğin "Germany" ya da "Munich, Bavaria, Germany"')
    if (yer.arbeitsagentur !== null && !metin(yer.arbeitsagentur)) s.push("yer.arbeitsagentur: Almanca şehir adı ya da null olmalı")
    if (typeof yer.yaricapKm !== "number" || yer.yaricapKm < 0 || yer.yaricapKm > 200) s.push("yer.yaricapKm: 0-200 arası sayı olmalı")
  }

  const izin = p.izinler
  if (!nesne(izin) || typeof izin.linkedin !== "boolean" || typeof izin.arbeitsagentur !== "boolean") {
    s.push("izinler: linkedin ve arbeitsagentur için true ya da false olmalı (kullanıcının kendi cevabı)")
  }

  const a = p.aramalar
  if (!nesne(a)) s.push("aramalar: nesne olmalı")
  else {
    for (const [alan, enCok] of [["linkedin", 3], ["arbeitsagentur", 6], ["baslikKelimeleri", 25]] as const) {
      const v = a[alan]
      if (!metinler(v) || (v as string[]).length === 0) s.push(`aramalar.${alan}: en az bir metin olmalı`)
      else if ((v as string[]).length > enCok) s.push(`aramalar.${alan}: en çok ${enCok} tane olabilir`)
    }
  }
  return s
}
