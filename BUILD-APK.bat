@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==== Dang build Mplay ... (lan dau mat 15-30 phut) ====

rem Java di kem Android Studio
set "JAVA_HOME=%USERPROFILE%\.jdks\jbr-21.0.11"
if not exist "%JAVA_HOME%\bin\java.exe" set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
if not exist "%JAVA_HOME%\bin\java.exe" (echo KHONG TIM THAY JAVA. Hay mo Android Studio mot lan roi chay lai. & pause & exit /b 1)

rem Android SDK
set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not exist "%ANDROID_HOME%" (echo KHONG TIM THAY ANDROID SDK o %ANDROID_HOME% & pause & exit /b 1)
set "SDKF=%ANDROID_HOME:\=/%"
> local.properties echo sdk.dir=%SDKF%

rem Xoa bo nho tam cau hinh cu (hay bi hong, gay loi "Could not load the value of field")
if exist ".gradle\configuration-cache" rmdir /s /q ".gradle\configuration-cache"
if exist "buildSrc\.gradle\configuration-cache" rmdir /s /q "buildSrc\.gradle\configuration-cache"
call gradlew.bat --stop >nul 2>&1

call gradlew.bat assembleFreeDynamicRelease --no-configuration-cache
if errorlevel 1 (echo. & echo ==== BUILD LOI. Chup man hinh doan chu do o tren gui cho Claude ==== & pause & exit /b 1)

if not exist "APK" mkdir "APK"
copy /y "mplay-app\build\outputs\apk\freeDynamic\release\mplay-app-free-dynamic-release.apk" "APK\Mplay.apk" >nul
echo.
echo ==== XONG! File APK: %~dp0APK\Mplay.apk ====
rem Goi tu PHAT-HANH.bat thi khong dung lai
if /i "%~1"=="tiep" exit /b 0
explorer "%~dp0APK"
pause
