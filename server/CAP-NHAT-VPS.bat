@echo off
chcp 65001 >nul
echo ==== Cap nhat may chu Mplay tren VPS ====
rem Chay ban install.sh tren may nay (khong cho GitHub cap nhat)
scp "%~dp0install.sh" root@103.77.172.160:/tmp/mplay-install.sh && ssh root@103.77.172.160 "bash /tmp/mplay-install.sh"
rem Chep thang ban relay moi nhat tu may nay len VPS (GitHub co the con luu ban cu vai phut)
scp "%~dp0mplay_relay.py" root@103.77.172.160:/opt/mplay/mplay_relay.py && ssh root@103.77.172.160 "systemctl restart mplay-relay && systemctl is-active mplay-relay"
rem Khu game: chep cac game web (Co tuong, Co vua, Caro, Tien len, Ta la) len VPS
ssh root@103.77.172.160 "mkdir -p /var/www/mplay/games"
for %%G in (common cotuong covua caro tienlen tala sam chan rubik tank vuon thuvuong phaothu thehon toan) do scp -r "%~dp0..\games\%%G" root@103.77.172.160:/var/www/mplay/games/
rem Danh sach game (mkodi doc file nay de hien muc Giai tri)
scp "%~dp0..\games\list.json" root@103.77.172.160:/var/www/mplay/games/list.json
pause
