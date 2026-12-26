// Excel ve Word dosyaları aslında içinde XML duran birer zip'tir. İkisinin ortak parçaları burada.
export const BAS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
export const BAGLAR = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
export const PAKET = "http://schemas.openxmlformats.org/package/2006"

export const kodla = (m: string) => new TextEncoder().encode(m)

export const xml = (m: string) =>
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

export function birlestir(p: Uint8Array[]): Uint8Array {
  const b = new Uint8Array(p.reduce((n, x) => n + x.length, 0))
  let i = 0
  for (const x of p) {
    b.set(x, i)
    i += x.length
  }
  return b
}

/** Sıkıştırmasız zip. */
export function zip(dosyalar: [string, string][]): Uint8Array {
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
