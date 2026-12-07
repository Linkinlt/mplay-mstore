@echo off
chcp 65001 >nul
echo ==== Cap nhat may chu Mplay tren VPS ====
ssh root@103.77.172.160 "curl -fsSL https://raw.githubusercontent.com/Linkinlt/mplay-games/main/server/install.sh | bash"
rem Chep thang ban relay moi nhat tu may nay len VPS (GitHub co the con luu ban cu vai phut)
scp "%~dp0mplay_relay.py" root@103.77.172.160:/opt/mplay/mplay_relay.py && ssh root@103.77.172.160 "systemctl restart mplay-relay && systemctl is-active mplay-relay"
pause
