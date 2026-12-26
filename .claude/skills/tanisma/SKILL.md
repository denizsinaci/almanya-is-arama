---
name: tanisma
description: Kullanıcıyı CV'sinden tanır, eksikleri tek mesajda sorar ve arama profilini kaydeder. Profil henüz yoksa (veri/profil.json), kullanıcı "başla", "kurulum", "CV'm değişti" ya da "profilimi yenile" dediğinde kullan.
---

# Tanışma

Amaç: Kullanıcı en fazla iki mesaj yazsın. Biri CV, biri kalan soruların cevabı.

## 1. CV'yi iste

Kullanıcı CV'yi zaten verdiyse bu adımı atla. Vermediyse şunu yaz:

> Merhaba! Sana Almanya'da iş arayacağım. Önce seni tanıyayım.
>
> **CV'ni PDF olarak bu pencereye sürükle ve gönder.** CV'n yoksa da olur, sonra birlikte hazırlarız; şimdilik kendini iki üç cümleyle anlat: mesleğin, kaç yıl deneyimin var, hangi programları kullanıyorsun, İngilizce ve Almancan ne seviyede?
>
> Bilmen gereken: CV'ni Claude okur, yani içeriği Claude'u yapan Anthropic'e gider. İş sitelerine CV'n gitmez, onlara yalnızca arama kelimeleri ve şehir gider.

- PDF'yi Read ile oku. 10 sayfadan uzunsa ilk 10 sayfa yeter.
- Word dosyasını okuyamıyorsan PDF olarak kaydedip yeniden sürüklemesini iste.
- CV'yi kopyalama, başka yere kaydetme. Bilgileri yalnızca kullanıcı bir ilana CV isteyince **basvuru** becerisi `veri/cv.json` dosyasına yazar. Dosya zaten varsa ve kullanıcı yeni CV verdiyse onu da güncelle.

## 2. Anladığını özetle, eksikleri tek mesajda sor

CV'den al: meslek, deneyim yılı, beceriler (programlar, makineler, belgeler, ehliyet), eğitim, dil seviyeleri. Tek mesajda bir özet ve numaralı sorular yaz:

> CV'ni okudum: 5 yıllık makine mühendisi, SolidWorks ve ANSYS, İngilizce C1, Almanca yok. Yanlış varsa düzelt.
>
> Birkaç şey kaldı, tek mesajda yazabilirsin:
> 1. Almanya'da çalışma iznin var mı, yoksa Mavi Kart gibi bir izin mi gerekiyor?
> 2. Belirli bir şehir mi, yoksa tüm Almanya mı?
> 3. LinkedIn'de de arayayım mı? İlanların çoğu orada. LinkedIn otomatik aramaya izin vermiyor, bu yüzden giriş yapmadan ve az sayıda arama yaparım. (Evet / Hayır)
> 4. Arbeitsagentur'da da arayayım mı? Almanya'nın resmî iş sitesi. O da otomatik aramaya izin vermiyor, bu yüzden az sayıda arama yaparım. (Evet / Hayır)

Kurallar:
- **Çalışma iznini tahmin etme.** İsim, doğum yeri, uyruk ya da ülke yeterli değil; her zaman sor. CV'de açıkça yazıyorsa ("Blue Card seit 2025") yazdığını söyleyip doğrulat.
- **LinkedIn ve Arbeitsagentur için cevap şart.** Kullanıcı bu iki soruyu atlarsa bir kez daha sor. Yine cevap yoksa `false` yaz.
- CV'de İngilizce ya da Almanca seviyesi yoksa aynı mesaja soru olarak ekle.
- **Mühendis, mimar, yazılımcı ve aşağıda korunan sayılmayan diğer üniversite mesleklerinde üç soruyu (diploma, kiralık işçi, Ausbildung) sorma.** Mühendis ve mimarda korunan şey unvandır; bir firmada çalışmak için bu soru gerekmez. Kullanıcı konuyu kendisi açarsa cevapla.
- **Korunan meslekler** (reglementierte Berufe: sağlık, güvenlik ve sosyal alan; doktor, diş hekimi, eczacı, hemşire, ebe, fizyoterapist, öğretmen, çocuk eğitmeni gibi): CV'de diplomanın Almanya'da tanındığı yazmıyorsa sor: "Diploman Almanya'da tanındı mı (Anerkennung)? Tanındı / işlem sürüyor / başvurmadım". Diplomasını Almanya'da almışsa sorma. Diğer mesleklerde bu soruyu hiç sorma. Sağlık, eğitim ya da sosyal alandaki bir mesleğin korunup korunmadığından emin değilsen sor.
- **Kiralık işçi ilanları:** Meslek depo, üretim, lojistik, bakım, temizlik, zanaat ya da büro yardımcılığıysa sor: "Kiralık işçi şirketleri (Zeitarbeit) üzerinden çalışmak olur mu? Sözleşmen o şirketle olur, işi başka bir firmada yaparsın. (Evet / Hayır)". Diğer mesleklerde sorma.
- **Ausbildung:** Kullanıcı yazdıysa ya da CV'de ne meslek ne üniversite varsa (örneğin yeni lise mezunu) sor: "İş mi arıyorsun, Ausbildung mu?"
- **Almanca zayıf, meslek Almancaya bağlıysa** (bakım, satış, büro, öğretmenlik, müşteri işleri) özetin altına bir cümle ekle: "Bu meslekte ilanların çoğu iyi Almanca ister, liste kısa olabilir."
- CV'de açıkça yazan bir şeyi sorma. Bunların dışında soru ekleme.
- Kullanıcının cevabı açıksa onay isteme, devam et.

## 3. Profili kaydet

`veri/profil.json` dosyasını yaz. İsim, adres, telefon, e-posta, doğum tarihi, fotoğraf ve uyruk **yazılmaz**.

```json
{
  "ozet": "5 yıllık makine mühendisi; mekanik tasarım ve ürün geliştirme",
  "meslek": "Makine mühendisi",
  "deneyimYili": 5,
  "beceriler": ["SolidWorks", "CATIA V5", "Ansys", "GD&T"],
  "diller": { "Türkçe": "ana dil", "İngilizce": "C1", "Almanca": "yok" },
  "calismaIzni": "Yok, Mavi Kart gerekiyor",
  "yer": { "aciklama": "tüm Almanya", "linkedin": "Germany", "arbeitsagentur": null, "yaricapKm": 50 },
  "izinler": { "linkedin": true, "arbeitsagentur": true },
  "aramalar": {
    "linkedin": ["mechanical engineer", "mechanical design engineer", "simulation engineer FEA"],
    "arbeitsagentur": ["Mechanical Engineer", "Design Engineer", "Konstruktionsingenieur", "Simulation Engineer"],
    "baslikKelimeleri": ["mechanical", "mechanik", "konstrukt", "maschinenbau", "design engineer", "simulation", "CAD", "FEA", "FEM"]
  }
}
```

Yalnızca gerekince eklenen alanlar:

- `"diplomaDurumu": "Anerkennung sürüyor, Defizitbescheid var"`: korunan mesleklerde kullanıcının cevabı.
- `"aranan": "ausbildung"`: Ausbildung arıyorsa. Yazılmazsa iş aranır. Arama kelimelerine de "Ausbildung" ekle ("Ausbildung Pflegefachmann").
- `"zeitarbeit": true`: kullanıcı kiralık işçi ilanlarına "evet" dediyse.

Alanların kuralları:

- `izinler`: yalnızca kullanıcının kendi "evet" cevabı `true` olur.
- `aramalar.linkedin`: **en çok 3** iş unvanı, birbirinden farklı olsun, en önemlisi başta. Mühendislik ve yazılım gibi İngilizce ilanı bol mesleklerde Almancası az olan için İngilizce unvanlar, Almancası B2 ve üstüyse karışık. İlanları Almanca çıkan mesleklerde (bakım, satış, muhasebe, zanaat, lojistik, mutfak) kullanıcının Almancası ne olursa olsun Almanca unvanlar.
- `aramalar.arbeitsagentur`: en çok 6 unvan. Bu sitede ilanların çoğu Almanca: mesleğin Almanca adını ve yakın adlarını yaz ("Pflegefachkraft", "Gesundheits- und Krankenpfleger"), İngilizce unvanı yalnızca o meslekte kullanılıyorsa ekle. Diploması tanınma sürecindeyse aramalardan biri "… in Anerkennung" olsun ("Pflegefachkraft in Anerkennung").
- `aramalar.baslikKelimeleri`: en çok 25. İlan **başlığında** aranır. Mesleğin İngilizce ve Almanca kökleri. Tek başına çok geniş kelime yazma ("engineer", "manager", "assistent").
- `yer`: Tek şehir istenirse `linkedin` için İngilizce ad, eyalet ve ülke ("Munich, Bavaria, Germany"), `arbeitsagentur` için Almanca ad ("München"). Birden çok şehir ya da tüm Almanya için `"Germany"` ve `null` yaz, istediği şehirleri `aciklama` içine koy; ayıklamayı sen yaparsın. CV'de şu an Almanya'da yaşadığı şehir yazıyorsa yalnızca şehir adını ekle ("tüm Almanya; şu an Köln'de").

Sonra çalıştır: `ilan durum` (Mac'te `sh ilan.sh durum`, Windows'ta `./ilan.cmd durum`). `profil` alanı `tamam` değilse listelenen sorunları düzelt.

## 4. Aramaya geç

Bir cümleyle hazır olduğunu söyle ve hemen **is-ara** becerisiyle ilk aramayı başlat. Kullanıcı yalnızca profili güncellemek istediyse arama başlatma.
