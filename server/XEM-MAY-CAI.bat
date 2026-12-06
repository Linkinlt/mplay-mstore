@echo off
chcp 65001 >nul
echo ==== Cac may da cai Mplay ====
ssh root@103.77.172.160 "cat /var/lib/mplay/thiet-bi.txt 2>/dev/null || echo Chua co may nao gui thong tin.; echo; echo Link xem tren dien thoai: http://103.77.172.160/tk-$(cat /var/lib/mplay/web_token)/"
pause
