@echo off
chcp 65001 >nul
title Doi game PS1 sang CHD
set "TOOL=%~dp0chdman.exe"
if not exist "%TOOL%" (
  echo Chua co file chdman.exe trong thu muc nay: %~dp0
  echo Hay chep chdman.exe ^(lay tu bo MAME^) vao cung thu muc voi file .bat nay.
  pause
  exit /b
)
set "SRC=%~1"
if "%SRC%"=="" set "SRC=%~dp0"
echo ==== Doi tat ca game .cue trong: %SRC% ====
set COUNT=0
for /r "%SRC%" %%F in (*.cue) do (
  if exist "%%~dpnF.chd" (
    echo Da co san: %%~nF.chd
  ) else (
    echo.
    echo ==^> Dang doi: %%~nxF
    "%TOOL%" createcd -i "%%F" -o "%%~dpnF.chd"
    set /a COUNT+=1
  )
)
echo.
echo ==== XONG! File .chd nam canh file .cue goc. Kiem tra choi duoc roi hay xoa file .bin/.cue cu. ====
pause
