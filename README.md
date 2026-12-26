# Almanya'da iş arama

"Bana iş ara" yazarsın. Claude, LinkedIn, Arbeitsagentur ve Arbeitnow'daki ilanlara bakar, en uygun olanların metnini baştan sona okur ve sana Türkçe bir liste verir: neden uygun, nelere dikkat etmeli, Almanca gerçekten şart mı.

Beğendiğin ilanın numarasını yazarsan o ilana göre CV'ni ve ön yazını da hazırlar.

Her meslek için çalışır, Ausbildung da arar: ne arayacağını CV'nden çıkarır. Kendi bilgisayarında çalışır, arada bir sunucu yoktur.

> **Ücretli Claude gerekir.** Paket ücretsiz, ama Claude'un **Code** bölümünde çalışır. Bunun için ücretli bir Claude aboneliği lazım (en az Pro). Ücretsiz Claude hesabı yetmez.

## Kurulum

Terminal açman gerekmez.

1. [Claude'un masaüstü uygulamasını](https://claude.com/download) kur ve hesabınla giriş yap. Telefon uygulaması ve tarayıcı olmaz.
2. Uygulamada **Code** bölümüne geç. Çalışma yeri olarak **Local**'ı seç.
3. **Open folder…** ile yeni, boş bir klasör aç. Adı örneğin `almanya-is-arama` olsun.
4. Şunu kopyalayıp yapıştır ve gönder:

```text
Bu klasöre Almanya'da iş arama paketini kur ve başlat. Paket: https://github.com/denizsinaci/almanya-is-arama

1. Paketi indir: https://github.com/denizsinaci/almanya-is-arama/archive/refs/heads/main.tar.gz
   Arşivi doğrudan bu klasörün içine aç (tar, --strip-components 1). git clone kullanma.
   Paket klasörde zaten varsa üstüne aç. Klasörde başka dosyalar varsa önce almanya-is-arama adında bir alt klasör aç.
2. BASLA.md dosyasını oku ve adımlarını sırayla uygula: bilgisayarımda eksik olanı bul, kur, sonra aramaya geç.

Yazılımcı değilim. Benimle Türkçe, kısa ve sade konuş.
```

Claude paketi indirir, bilgisayarında eksik olan varsa ([Deno](https://deno.com) adlı ücretsiz program, yaklaşık 45 MB) onu da aynı klasöre koyar. Bilgisayarın geri kalanında bir şey değişmez, yönetici şifresi gerekmez.

Claude bir komut çalıştırmadan önce sana sorabilir, onayla. Sonra CV'ni PDF olarak pencereye sürüklersin, birkaç soruya cevap verirsin, arama başlar.

## Kullanım

Ertesi gün aynı sohbete dön ve `bana iş ara` yaz. Yeni sohbet açarsan yine aynı klasörü seç. Günde bir kez yeterli; sonraki aramalar yalnızca yeni ilanlara bakar.

**CV ve ön yazı.** Listeden beğendiğin ilanın numarasını yaz. Claude ilanın istedikleriyle senin gerçekten yaptıklarını karşılaştırır, ortak olanları öne çıkarır ve `basvurular` klasörüne iki dosya koyar: CV ve ön yazı. İkisi de tamamlanmış olur; okur, istediğin yeri değiştirirsin. Bilgisayarında Word varsa Word, yoksa PDF olarak. İlanda istenip sende olmayanları CV'ye yazmaz, sana ayrıca söyler. CV'n yoksa birkaç soruyla birlikte hazırlarsınız.

**Listeyi kaydetme.** Her aramanın sonunda Claude listeyi dosyaya kaydetmek isteyip istemediğini sorar. "Evet" dersen ilanlar bağlantılarıyla birlikte `listeler` klasörüne yazılır: bilgisayarında Excel varsa Excel, yoksa PDF olarak. Her ilanın istediği dil ayrı bir sütunda yazar.

Şunları da yazabilirsin:

- `3'ü anlat`
- `3 için CV ve ön yazı hazırla`
- `Almancam B1 oldu`
- `artık yalnızca Münih çevresine bak`
- `LinkedIn'de arama`
- `kiralık işçi ilanları da olur`
- `iş değil, Ausbildung arıyorum`
- `listeyi Excel olarak kaydet`

## Bilmen gerekenler

- **LinkedIn ve Arbeitsagentur otomatik aramaya izin vermiyor.** Bu yüzden ikisi de yalnızca sen "evet" dersen açılır. LinkedIn'e giriş yapılmaz. Program her ikisine de günde en çok 30 istek gönderir ve site uyarı verdiği anda o gün için durur. Yine de site bağlantını geçici olarak kısıtlayabilir; sorumluluk sende.
- **CV'n nereye gider?** CV'ni ve ilanları Claude okur, yani içerikleri Anthropic'e gider. İş sitelerine CV'n gitmez, yalnızca arama kelimeleri ve şehir gider. Arama profilin ve ilanlar bilgisayarında, kurduğun klasörün içindeki `veri` klasöründe durur. İsmin, adresin ve telefonun arama profiline yazılmaz. CV hazırlatırsan iletişim bilgilerin ve iş geçmişin de aynı `veri` klasörüne, hazırlanan dosyalar `basvurular` klasörüne yazılır; ikisi de yalnızca senin bilgisayarında durur.
- **Claude yanılabilir.** Başvurmadan önce ilanı kendin aç ve oku.
- **Almanca mesleğe göre değişir.** Mühendislik ve yazılımda İngilizceyle iş bulunabiliyor. Bakım, satış, büro gibi işlerde ilanların çoğu iyi Almanca ister, Almancan azsa liste kısa olur.
- **Diploma tanınması (Anerkennung).** Doktor, hemşire, öğretmen gibi mesleklerde yabancı diplomanın Almanya'da tanınması gerekir. Claude ilandaki şarta bakar, ama kesin bilgi için [resmî siteye](https://www.anerkennung-in-deutschland.de) bak.
- **CV ve ön yazıyı göndermeden önce mutlaka kendin kontrol et.** Program, bilgilerinde olmayan bir beceriyi, sayıyı, kıdemi ya da dil seviyesini reddeder; ama her yanlış cümleyi yakalayamaz.
- **Senin yerine başvurmaz.** Dosyaları sen gönderirsin.
- Kiralık işçi ilanları (Zeitarbeit) Arbeitsagentur'da yalnızca istersen aranır. Arada kaçan olursa listede "Dikkat" bölümünde yazar.

## Güncelleme ve kaldırma

Güncellemek için aynı klasörde aynı metni yeniden gönder; profilin ve ilan geçmişin durur. Kaldırmak için klasörü sil; saklamak istediğin dosyaları önce `listeler` ve `basvurular` klasörlerinden al.

## Teşekkür

Bu paket [AI Job Search](https://github.com/ai-job-search-dev/ai-job-search) projesinden doğdu (Mads Lorentzen ve katkıda bulunanlar, MIT). İş sitelerini okuyan kod [community-portals](https://github.com/ai-job-search-dev/community-portals) deposundan alındı; değerlendirme kuralları asıl projedekilerden yola çıkılarak yazıldı. Burada eklenenler: Türkçe kullanım, Almanya'ya göre kurallar, Word, Excel ve PDF dosyaları, CV'deki bilgilerin denetimi, terminal gerektirmeyen kurulum ve programın içine konmuş günlük sınırlar.

## Geliştirenler için

`deno task test` internetsiz testleri çalıştırır. Günlük sınırlar `program/sinir.ts` içinde.

Lisans: [MIT](LICENSE)
