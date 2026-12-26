@echo off
rem Is arama programini calistirir (Windows). Mac icin: ilan.sh
rem
rem   ./ilan.cmd hazirla                  bilgisayarda eksik olani bulur ve indirir
rem   ./ilan.cmd durum, tara, oku, bitti, kaydet, bul, basvuru
rem
rem Bu dosya ASCII ve CRLF kalmali.
setlocal
cd /d "%~dp0"
set "PATH=%~dp0deno;%PATH%"
if /i "%~1"=="hazirla" goto hazirla
where deno >nul 2>nul
if errorlevel 1 goto yok
if /i "%~1"=="kaydet" goto kaydet
if /i "%~1"=="basvuru" goto basvuru
call deno task --quiet ilan %*
exit /b %errorlevel%

:kaydet
set "OFIS=Excel"
set "BICIM=--excel"
goto dosya

:basvuru
set "OFIS=Word"
set "BICIM=--word"

:dosya
reg query "HKCR\%OFIS%.Application\CLSID" >nul 2>nul
if errorlevel 1 set "BICIM=--pdf"
call deno task --quiet ilan %* %BICIM%
exit /b %errorlevel%

:hazirla
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0hazirla.ps1"
exit /b %errorlevel%

:yok
echo HATA: Deno yok. Once sunu calistir: ./ilan.cmd hazirla
exit /b 1
