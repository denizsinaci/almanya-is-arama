# Başlangıç

Bu dosya Claude içindir. Kullanıcı bu paketi kurup iş aramaya başlamak istiyor. Yazılımcı olmayabilir: Türkçe, kısa ve sade yaz; komutları ve dosya adlarını anlatma.

Bu dosyanın durduğu klasör paketin klasörüdür. Aşağıdaki bütün yollar bu klasöre göredir.

## 1. Eksikleri tamamla

Paketin tek ihtiyacı Deno adlı ücretsiz program. Önce kullanıcıya bir cümle yaz:

> Paket indi. Şimdi bilgisayarında eksik bir şey var mı bakıyorum; varsa yalnızca bu klasörün içine indireceğim.

Sonra çalıştır (süre sınırı 5 dakika olsun):

- Mac: `sh ilan.sh hazirla`
- Windows: `./ilan.cmd hazirla`

Son satır `HAZIR` ise devam et. `HATA:` yazıyorsa nedenini kullanıcıya sade bir cümleyle anlat ve ne yapması gerektiğini söyle. Kullanıcıya sormadan başka bir yoldan (brew, winget, npm) program kurma.

## 2. Kuralları oku

`CLAUDE.md` dosyasını oku ve bu sohbet boyunca uy. Sohbet, paket inmeden önce açıldığı için bu dosya kendiliğinden yüklenmemiş olabilir.

## 3. Tanış ve ara

**tanisma** becerisini kullan, bitince o seni **is-ara** becerisine geçirir. Beceri listende görünmüyorsa dosyaları doğrudan oku ve uygula: `.claude/skills/tanisma/SKILL.md`, `.claude/skills/is-ara/SKILL.md`; CV ve ön yazı için `.claude/skills/basvuru/SKILL.md`.

Profil zaten varsa (`ilan durum` çıktısında `profil` alanı "tamam") kullanıcı paketi güncellemiştir: tanışmayı atla, aramaya geç.

## 4. Nasıl geri döneceğini söyle

İlk listeden sonra, listenin altına şunu ekle:

> Yarın bu sohbete dönüp "bana iş ara" yazman yeterli. Yeni sohbet açarsan klasör olarak yine **<klasörün adı>** klasörünü seç.
