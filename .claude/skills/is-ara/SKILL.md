---
name: is-ara
description: LinkedIn, Arbeitsagentur ve Arbeitnow'da kullanıcının profiline göre iş arar, ilanları okur ve uygun olanları Türkçe listeler. Kullanıcı "bana iş ara", "iş bul", "yeni ilan var mı", "bugünkü ilanlar" dediğinde kullan.
---

# İş arama

Arama iki üç dakika sürer. Başlarken bunu bir cümleyle söyle.

Komutlar burada `ilan <iş>` diye yazılır. Mac'te `sh ilan.sh <iş>`, Windows'ta `./ilan.cmd <iş>` olarak çalıştır.

## 1. Hazırlık

1. `ilan durum` çalıştır (dosyanın olup olmadığına başka komutla bakma). `profil` alanı "yok" ise **tanisma** becerisine geç, "tamam" ise `veri/profil.json` dosyasını oku.
2. `degerlendirilmemis` 0'dan büyükse önceki arama yarım kalmış. Önce `veri/okunacak/` içindeki dosyaları 3. ve 4. adıma göre bitir, sonra yeni aramaya geç.

## 2. Ara ve seç

1. `ilan tara` (süre sınırı 5 dakika olsun).
2. `veri/aday-listesi.md` dosyasını oku. Yalnızca başlığa, şirkete ve yere bakarak seç:
   - **Oku:** profile en uygun olanlar. LinkedIn'den en çok 20 (komutun çıktısındaki kalan sayıyı geçme), Arbeitsagentur'dan en çok 20, Arbeitnow'dan en çok 15.
   - **Sakla:** uygun görünüp bugünkü sayıya sığmayanlar.
   - **Geri kalan** elenir: başka meslek, kullanıcının seviyesinden çok farklı unvan, istemediği şehir, Almanya dışı. Staj, Werkstudent ve Ausbildung ilanları da elenir; profilde `aranan` "ausbildung" ise tersine yalnızca Ausbildung ilanları kalır.
   - İlanın Almanca yazılmış olması eleme sebebi değildir.
3. `ilan oku <id> <id> ... --sakla <id> <id> ...` (süre sınırı 5 dakika). Saklanacak yoksa sonda yalnızca `--sakla` kalır.

## 3. Metinleri değerlendir

`veri/okunacak/` içindeki bütün dosyaları baştan sona oku. Her ilan için sırayla bak:

**a) Çalışma izni.** Kullanıcının izni varsa bu adımı atla. İzin gerekiyorsa:
- "AB vatandaşı olmalı", "geçerli çalışma izni şart", "we cannot sponsor" → elenir.
- Güvenlik soruşturması (Sicherheitsüberprüfung) → elenmez ama "Dikkat" bölümüne yaz; AB dışından gelenler için zor olabilir.
- "visa support", "relocation", "Blue Card" → olumlu, belirt.
- Hiçbir şey yazmıyorsa → elenmez, "vize desteği yazmıyor" de.

**b) Almanca.** Tek bir kelimeye değil, cümlenin tamamına bak:

| İlanda yazan | Anlamı |
|---|---|
| "fluent German", "Deutsch C1", "verhandlungssicher", "gute Deutschkenntnisse" | Şart. Kullanıcının seviyesi düşükse elenir. |
| "German **or** English", "Deutsch **oder** Englisch", "Deutsch- **und/oder** Englischkenntnisse", "B2 in either one" | Biri yeter. |
| "German is a plus", "von Vorteil", "wünschenswert", "willingness to learn" | Şart değil. |
| İlan Almanca, ama yalnızca İngilizce istiyor | Şart değil. "Önce sor" notuyla göster. Bunlar değerli: çoğu kişi bakmadan geçer. |
| Almancadan hiç söz edilmiyor, ilan İngilizce | Şart değil. |
| Almancadan hiç söz edilmiyor, ilan Almanca | Belirsiz. Uygunsa "ilan Almanca, dil şartı yazmıyor; önce sor" notuyla göster. |

Kullanıcının seviyesi istenenin bir basamak altındaysa eleme, farkı yaz.

İngilizce için de aynı tablo geçerli: "Englisch wünschenswert" şart değildir.

**c) Diploma ve belge.** Profilde `diplomaDurumu` varsa bak:
- "Examen", "examinierte Pflegefachkraft", "staatlich anerkannt", "Approbation", "Berufserlaubnis", "Berufsurkunde" şart ve kullanıcınınki henüz tanınmamış → elenir.
- İlan tanınma sürecinde olanları kabul ediyorsa ("in Anerkennung", "Anerkennungsverfahren", "Unterstützung bei der Anerkennung", "Anpassungslehrgang", "Kenntnisprüfung") → elenmez. Bunlar değerli, listede öne al ve belirt.
- Tanınma beklerken yapılabilecek yardımcı işler (örneğin "Pflegehelfer") → kullanıcının seviyesinin altında olduğunu yazarak göster, en çok 2 tane.
- Yalnızca "abgeschlossene Ausbildung als …" yazıyorsa ya da hiçbir şey yazmıyorsa → elenmez: "tanınma sürecinde olanları alıyorlar mı, önce sor".
- "Anerkennung" her zaman diploma demek değil: "Anerkennung von Vordienstzeiten" eski çalışma yıllarının sayılmasıdır, "als Anerkennung für Ihren Einsatz" teşekkür demektir. Cümleyi oku.

Her meslekte: ehliyet, forklift belgesi, sertifika gibi açık bir şart kullanıcıda yoksa "Dikkat" bölümüne yaz. Onsuz iş yapılamıyorsa ele (örneğin şoförlükte ehliyet).

**d) İşin kendisi.** Asıl görevler ve zorunlu şartlar kullanıcının deneyimiyle örtüşüyor mu? Unvana değil yapılan işe bak. Bir iki öğrenilebilir eksik sorun değil, temel bir şart eksikse elenir. Deneyim yılı çok üstündeyse ya da altındaysa belirt.

**e) Yer.** Taşınma gerektirmesi eleme sebebi değildir. Kullanıcı belirli bir şehir söylediyse ona göre bak. Şu an yaşadığı şehre yakın ilanlar taşınma istemez: iki ilan eşitse yakın olanı öne al ve yakın olduğunu yaz.

**f) Eksik metin.** Metin kısaltılmışsa (Arbeitsagentur'daki ortak site ilanları) eksik bilgiyi tahmin etme, "tam metin bağlantıda" de. Metni neredeyse boş gelen ilanı tabloya koyma, "metni boş gelen" diye say.

## 4. Sonucu yaz

En iyi **en çok 10** ilanı uygunluk sırasıyla `veri/sonuclar/<bugünün tarihi>.md` dosyasına yaz (aynı gün ikinci arama ise `-2` ekle). Dosyayı Write aracıyla yaz, kabuk komutuyla değil; yoksa kullanıcıya gereksiz izin sorusu çıkar. Biçim:

```markdown
**60 ilan okudum. 30'u Almanca istemiyor, 6'sında belli değil. Sana en uygun 8 tanesi:**

| # | İlan | Yer | Dil şartı | Neden uygun | Dikkat |
|---|---|---|---|---|---|
| 1 | [Şirket, Unvan](bağlantı) | Berlin | Akıcı İngilizce; Almanca avantaj | 5 yıl, SolidWorks | Vize desteği yazmıyor |

Elediklerim: 24 Almanca şartı, 17 başka uzmanlık ya da deneyim yılı, 10 çalışma izni şartı, 1 metni boş gelen.

Bağlantılar:
1. https://…
```

- **"Dil şartı" her satırda dolu olur.** Kullanıcının seviyesini değil, ilanın istediğini kısaca yaz; ilanda seviye varsa onu da: "Almanca B2", "Çok iyi Almanca, iyi İngilizce", "Almanca ya da İngilizce", "Akıcı İngilizce; Almanca avantaj". İlan Almanca olup yalnızca İngilizce istiyorsa "Çok iyi İngilizce (ilan Almanca)". Hiç yazmıyorsa "Yazmıyor (ilan Almanca)" ya da "Yazmıyor (ilan İngilizce)". Aynı bilgiyi öteki sütunlarda tekrarlama; "önce sor" gibi notlar "Dikkat" sütununa.
- "Neden uygun" ve "Dikkat" en çok 10-12 kelime, ilanda gerçekten yazan şeylerden. Kiralık işçi sözleşmesi (Arbeitnehmerüberlassung), süreli sözleşme, vardiya, hafta sonu çalışması, yarı zamanlı iş, Ausbildung başlangıç tarihi ve son başvuru tarihi varsa "Dikkat" bölümüne yaz.
- Bağlantıyı ilandaki `Bağlantı:` satırından aynen al. Tablonun altındaki "Bağlantılar" bölümüne her ilanın adresini açık olarak da yaz: her pencerede tablodaki bağlantıya tıklanamaz.
- Bu biçim örnektir, sebepleri mesleğe göre yaz ("9 diploma tanınması şartı" gibi).
- Sayılar gerçekten saydığın sayılar olsun. Tablodakilerle elenenlerin toplamı okunan ilan sayısına eşit olur. "Belli değil": ilan Almanca ama dil şartı yazmıyor.
- Uygun ilan yoksa bunu açıkça söyle, listeyi doldurmak için zayıf ilan ekleme.

Sonra `ilan bitti veri/sonuclar/<dosya>.md` çalıştır. Bağlantı hatası verirse düzeltip yeniden çalıştır.

## 5. Kullanıcıya göster

Dosyadaki metni aynen sohbete yaz. Altına gerekiyorsa tek satır ekle:
- Bir site durduysa ya da sınır dolduysa: "LinkedIn bugün aramayı durdurdu, yarın devam ederim."
- Saklanan aday varsa: "24 uygun ilan yarına kaldı."

Sonra: "Bir ilanı merak ettiysen '3'ü anlat' yaz. Yarın yine 'bana iş ara' yazman yeterli."

En son, listede en az bir ilan varsa şu iki soru:

> 1. Hangi ilanı beğendin? Numarasını yaz, o ilana göre CV'ni ve ön yazı taslağını hazırlayayım.
> 2. Bu listeyi bağlantılarıyla birlikte bir dosyaya kaydedeyim mi? (Evet / Hayır)

- Kullanıcı yalnızca numara yazarsa **basvuru** becerisine geç. Birden çok numara yazarsa sırayla, her biri için ayrı ayrı.
- "3'ü anlat" derse `veri/metinler/<id>.txt` dosyasını oku ve anlat: iş ne, şartlar neler, onda olan ve olmayan ne, başvurmadan önce şirkete ne sormalı. Id için: `ilan bul veri/sonuclar/<dosya>.md 3`. Sonunda o ilana CV ve ön yazı isteyip istemediğini sor.

## 6. İstenirse dosyaya kaydet

Yalnızca kullanıcı "evet" derse ya da kendisi isterse: `ilan kaydet veri/sonuclar/<dosya>.md`

- Bilgisayarda Excel varsa Excel, yoksa PDF yazılır; program kendisi bakar, sen sorma. Kullanıcı biçimi söylediyse sona `--excel` ya da `--pdf` ekle.
- Dosyayı kendin yazma. Ad, tarih ve bağlantılar programdan gelir.
- Çıktıdaki dosyayı tıklanabilir bağlantı olarak ver ve yerini söyle: "Kaydettim: almanya-is-ilanlari-2027-01-05.xlsx. Bu klasördeki `listeler` klasöründe."
- Tablo hatası verirse sonuç dosyasındaki satırı 4. adımdaki biçime getir ve yeniden çalıştır.
- "Hayır" derse ya da cevap vermeden başka bir şey sorarsa yeniden sorma.
