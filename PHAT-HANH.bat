@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Phat hanh Mplay: build + VPS + Mstore
echo ============================================
echo   PHAT HANH MPLAY MOI
echo   1. Build APK
echo   2. Day len VPS Mplay (ep cap nhat cho cac may)
echo   3. Chep len Mstore (khu Tro choi)
echo ============================================
echo.
call "%~dp0BUILD-APK.bat" tiep
if errorlevel 1 exit /b 1
echo.
call "%~dp0DANG-BAN-MOI.bat"
