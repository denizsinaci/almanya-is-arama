#!/bin/sh
# İş arama programını çalıştırır. Mac içindir; Windows'ta Git Bash ile de çalışır (yoksa ilan.cmd).
#
#   sh ilan.sh hazirla                  bilgisayarda eksik olanı bulur ve indirir
#   sh ilan.sh durum | tara | oku | bitti | kaydet | bul | basvuru
#
# Tek ihtiyaç Deno (https://deno.com). Bilgisayarda varsa o kullanılır; yoksa bu klasörün içine,
# deno/ klasörüne iner. Yönetici şifresi gerekmez, bilgisayarın geri kalanında bir şey değişmez.
#
# Testler için: IS_ARAMA_DENO_ADRES başka bir indirme adresi verir. İmza denetimi yine yapılır.

set -eu

DENO_SURUM=2.9.10

hata() {
    echo "HATA: $1" >&2
    exit 1
}

deno_var() {
    deno --version 2>/dev/null | grep -q '^deno 2\.'
}

# $1: Excel ya da Word
office_var() {
    case "$(uname -s)" in
        MINGW* | MSYS* | CYGWIN*) reg query "HKCR\\$1.Application\\CLSID" >/dev/null 2>&1 ;;
        *) [ -d "/Applications/Microsoft $1.app" ] || [ -d "$HOME/Applications/Microsoft $1.app" ] ;;
    esac
}

indir() {
    [ "$(uname -s)" = Darwin ] || hata "Bu bilgisayar Mac değil. Windows'ta: ./ilan.cmd hazirla. Oturum bulutta açıldıysa çalışma yeri olarak Local seçilmeli."
    # İmzalar: github.com/denoland/deno sürüm sayfası. DENO_SURUM değişirse bunlar da değişir.
    case "$(uname -m)" in
        arm64)
            dosya=deno-aarch64-apple-darwin.zip
            imza=ca251cc3a3e5372d6e3e45fe897f618b85b810996d23397d5c07c2581e7d0b85
            ;;
        x86_64)
            dosya=deno-x86_64-apple-darwin.zip
            imza=23cf3f22b41bed39eb3b417f75420125241a6813f82d2e13c582b3d7da54f26c
            ;;
        *) hata "Bu Mac'in işlemcisi tanınmadı: $(uname -m)" ;;
    esac
    gecici="$(mktemp -d)"
    trap 'rm -rf "$gecici"' EXIT
    curl -fsSL "${IS_ARAMA_DENO_ADRES:-https://github.com/denoland/deno/releases/download/v$DENO_SURUM/$dosya}" -o "$gecici/deno.zip" ||
        hata "Deno indirilemedi. İnternet bağlantısını kontrol edip yeniden dene."
    [ "$(shasum -a 256 "$gecici/deno.zip" | cut -d ' ' -f 1)" = "$imza" ] ||
        hata "İnen dosya beklenen dosya değil, kullanılmadı. Yeniden dene."
    mkdir -p deno
    unzip -qo "$gecici/deno.zip" -d deno || hata "Deno açılamadı. Yeniden dene."
    deno_var || hata "Deno bu Mac'te çalışmadı. macOS sürümü eski olabilir."
}

# Fonksiyon içinde: dosya yarım inerse hiçbir şey çalışmasın.
main() {
    cd "$(dirname "$0")"
    PATH="$PWD/deno:$PATH"
    export PATH

    if [ "${1:-}" = hazirla ]; then
        for ad in CLAUDE.md deno.json program/ilan.ts .claude/settings.json .claude/skills/tanisma/SKILL.md .claude/skills/is-ara/SKILL.md .claude/skills/basvuru/SKILL.md; do
            [ -f "$ad" ] || hata "Paket eksik inmiş ($ad yok). Paketi gizli klasörleriyle birlikte yeniden indir."
        done
        case "$(uname -s)" in
            MINGW* | MSYS* | CYGWIN*) exec powershell -NoProfile -ExecutionPolicy Bypass -File hazirla.ps1 ;;
        esac
        if deno_var; then
            echo "Deno: var, bir şey indirilmedi."
        else
            echo "Deno: yok, indiriliyor (yaklaşık 45 MB)."
            indir
            echo "Deno: bu klasörün içine kondu."
        fi
        echo "HAZIR"
        return
    fi

    deno_var || hata "Deno yok. Önce şunu çalıştır: hazirla"
    case "${1:-}" in
        kaydet) if office_var Excel; then set -- "$@" --excel; else set -- "$@" --pdf; fi ;;
        basvuru) if office_var Word; then set -- "$@" --word; else set -- "$@" --pdf; fi ;;
    esac
    exec deno task --quiet ilan "$@"
}

main "$@"
