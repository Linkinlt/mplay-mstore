@echo off
chcp 65001 >nul
echo ===== KIEM TRA DUNG LUONG MAY CHU MPLAY (103.77.172.160) =====
ssh root@103.77.172.160 "echo; echo '--- O dia (Size=tong, Used=da dung, Avail=con trong) ---'; df -h / ; echo; echo '--- RAM ---'; free -h ; echo; echo '--- Game web + roms tren VPS ---'; du -sh /var/www/mplay/* 2>/dev/null | sort -h ; echo; echo '--- 10 thu muc lon nhat tren may ---'; du -xh / --max-depth=2 2>/dev/null | sort -h | tail -10"
echo.
pause
