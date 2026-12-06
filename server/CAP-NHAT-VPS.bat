@echo off
chcp 65001 >nul
echo ==== Cap nhat may chu Mplay tren VPS ====
ssh root@103.77.172.160 "curl -fsSL https://raw.githubusercontent.com/Linkinlt/mplay-games/main/server/install.sh | bash"
pause
