# Bilgisayarda eksik olani bulur ve indirir (Windows 10 ve 11). ./ilan.cmd hazirla bunu cagirir.
#
# Tek ihtiyac Deno (https://deno.com). Bilgisayarda varsa o kullanilir; yoksa bu klasorun icine,
# deno klasorune iner. Yonetici izni gerekmez, bilgisayarin geri kalaninda bir sey degismez.
#
# Testler icin: IS_ARAMA_DENO_ADRES baska bir indirme adresi verir. Imza denetimi yine yapilir.
# Bu dosya ASCII kalmali: Windows PowerShell kayitli dosyayi sistemin kod sayfasiyla okur.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$denoSurum = '2.9.10'
$hedef = Join-Path $PSScriptRoot 'deno'
$env:Path = $hedef + ';' + $env:Path

function DenoVar {
    if (-not (Get-Command deno -ErrorAction SilentlyContinue)) { return $false }
    try { return ((& deno --version | Select-Object -First 1) -match '^deno 2\.') } catch { return $false }
}

$gecici = $null
try {
    foreach ($ad in 'CLAUDE.md', 'deno.json', 'program/ilan.ts', '.claude/settings.json', '.claude/skills/tanisma/SKILL.md', '.claude/skills/is-ara/SKILL.md', '.claude/skills/basvuru/SKILL.md') {
        if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $ad))) { throw "Paket eksik inmis ($ad yok). Paketi gizli klasorleriyle birlikte yeniden indir." }
    }
    if (DenoVar) {
        Write-Output 'Deno: var, bir sey indirilmedi.'
    }
    else {
        Write-Output 'Deno: yok, indiriliyor (yaklasik 45 MB).'
        # Imzalar: github.com/denoland/deno surum sayfasi. $denoSurum degisirse bunlar da degisir.
        $dosya = 'deno-x86_64-pc-windows-msvc.zip'
        $imza = 'a450f28de01bcad49005eb4a1963883e871c19a0a1f642292882e5d079f3482d'
        if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') {
            $dosya = 'deno-aarch64-pc-windows-msvc.zip'
            $imza = 'e596785f62cff5b634258f31b09bb13dc4ed5d545e8a6daad387d48821ca009f'
        }
        $adres = $env:IS_ARAMA_DENO_ADRES
        if (-not $adres) { $adres = "https://github.com/denoland/deno/releases/download/v$denoSurum/$dosya" }

        $gecici = Join-Path ([IO.Path]::GetTempPath()) ('almanya-is-arama-' + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $gecici | Out-Null
        $zip = Join-Path $gecici 'deno.zip'
        try { Invoke-WebRequest -UseBasicParsing -Uri $adres -OutFile $zip }
        catch { throw 'Deno indirilemedi. Internet baglantisini kontrol edip yeniden dene.' }
        if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $imza) {
            throw 'Inen dosya beklenen dosya degil, kullanilmadi. Yeniden dene.'
        }
        New-Item -ItemType Directory -Force -Path $hedef | Out-Null
        Expand-Archive -LiteralPath $zip -DestinationPath $hedef -Force
        if (-not (DenoVar)) { throw 'Deno bu bilgisayarda calismadi.' }
        Write-Output 'Deno: bu klasorun icine kondu.'
    }
    Write-Output 'HAZIR'
}
catch {
    Write-Output ('HATA: ' + $_.Exception.Message)
    exit 1
}
finally {
    if ($gecici) { Remove-Item -LiteralPath $gecici -Recurse -Force -ErrorAction SilentlyContinue }
}
