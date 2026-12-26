@echo off
rem Is arama programini calistirir (Windows). Mac icin: ilan.sh
rem
rem   ./ilan.cmd hazirla                  bilgisayarda eksik olani bulur ve indirir
rem   ./ilan.cmd durum, tara, oku, bitti, kaydet
rem
rem Bu dosya ASCII ve CRLF kalmali.
setlocal
cd /d "%~dp0"
set "PATH=%~dp0deno;%PATH%"
if /i "%~1"=="hazirla" goto hazirla
where deno >nul 2>nul
if errorlevel 1 goto yok
if /i "%~1"=="kaydet" goto kaydet
call deno task --quiet ilan %*
exit /b %errorlevel%

:kaydet
set "BICIM=--pdf"
reg query "HKCR\Excel.Application\CLSID" >nul 2>nul
if not errorlevel 1 set "BICIM=--excel"
call deno task --quiet ilan %* %BICIM%
exit /b %errorlevel%

:hazirla
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0hazirla.ps1"
exit /b %errorlevel%

:yok
echo HATA: Deno yok. Once sunu calistir: ./ilan.cmd hazirla
exit /b 1
