@echo off
chcp 65001 >nul
echo ==== Kiem tra mang tu may nay den VPS Mplay (khoang 1 phut) ====
echo.
echo [1/3] Ping 60 lan den VPS...
ping -n 60 103.77.172.160 > "%TEMP%\mplay_ping.txt"
powershell -NoProfile -Command "Get-Content $env:TEMP\mplay_ping.txt -Tail 4"
echo.
echo [2/3] Duong di tu may nay den VPS (cac chang trung gian)...
tracert -d -h 15 -w 1500 103.77.172.160
echo.
echo [3/3] Tinh trang VPS (tai CPU, RAM, ping tu VPS ra ngoai)...
ssh root@103.77.172.160 "echo '--- Tai CPU (uptime) ---'; uptime; echo '--- RAM ---'; free -m; echo '--- May chu choi online ---'; systemctl is-active mplay-relay; echo '--- Ping tu VPS ra Google DNS (20 lan) ---'; ping -c 20 -q 8.8.8.8 | tail -2"
echo.
echo ==== XONG. Chup man hinh cua so nay gui Claude. ====
pause
