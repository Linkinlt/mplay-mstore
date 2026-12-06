@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Dang ban Mplay moi len VPS
if not exist "APK\Mplay.apk" (
  echo Chua co APK\Mplay.apk - hay chay BUILD-APK.bat truoc.
  pause
  exit /b
)
for /f "tokens=3" %%a in ('findstr /c:"versionCode = " mplay-app\build.gradle.kts') do set VC=%%a
for /f "tokens=3" %%a in ('findstr /c:"versionName = " mplay-app\build.gradle.kts') do set VN=%%~a
echo ==== Ban moi: %VN% (ma so %VC%) ====
echo.
choice /c CK /m "Bat buoc moi nguoi phai cap nhat? C = Co, K = Khong"
if errorlevel 2 (set FORCE=false) else (set FORCE=true)
set "MSG="
set /p MSG=Noi dung cap nhat (go khong dau, Enter de bo qua): 
> "APK\version.json" echo {"versionCode": %VC%, "versionName": "%VN%", "force": %FORCE%, "url": "http://103.77.172.160/files/Mplay.apk", "message": "%MSG%"}
echo.
echo Dang tai Mplay.apk len VPS...
scp "APK\Mplay.apk" root@103.77.172.160:/var/www/mplay/files/Mplay.apk || goto loi
scp "APK\version.json" root@103.77.172.160:/var/www/mplay/version.json || goto loi
echo.
echo ==== XONG! Cac may mo Mplay se thay thong bao cap nhat ban %VN% ====
pause
exit /b
:loi
echo.
echo ==== LOI khi tai len VPS. Kiem tra mang hoac chay server\TAO-KHOA-VPS.bat truoc. ====
pause
