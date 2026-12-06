@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==== MAY CHU CHOI ONLINE MPLAY ====
echo Dia chi IP cua may tinh nay (dung de nhap tren TV / dien thoai):
ipconfig | findstr /i "IPv4"
echo.
echo Cong: 7777
echo Dong cua so nay la tat may chu.
echo.
python mplay_relay.py --port 7777
echo.
echo May chu da dung. Neu bao loi "python" thi can cai Python.
pause
