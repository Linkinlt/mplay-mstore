#!/bin/bash
# Cài máy chủ Mplay trên VPS Ubuntu: máy chủ chơi online (cổng 7777) + nơi để file tải thẳng (cổng 80).
set -e
echo "==> Cập nhật và cài phần mềm cần thiết…"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y python3 nginx ufw curl

echo "==> Chuẩn bị trang thống kê (link bí mật)…"
mkdir -p /var/lib/mplay
[ -s /var/lib/mplay/web_token ] || head -c 9 /dev/urandom | od -An -tx1 | tr -d ' \n' > /var/lib/mplay/web_token
TOKEN=$(cat /var/lib/mplay/web_token)
mkdir -p /var/www/mplay/tk-$TOKEN
chown -R nobody:nogroup /var/www/mplay/tk-$TOKEN /var/lib/mplay

echo "==> Cài máy chủ chơi online…"
mkdir -p /opt/mplay
curl -fsSL https://raw.githubusercontent.com/Linkinlt/mplay-games/main/server/mplay_relay.py -o /opt/mplay/mplay_relay.py
cat > /etc/systemd/system/mplay-relay.service <<'UNIT'
[Unit]
Description=Mplay online relay
After=network.target

[Service]
ExecStart=/usr/bin/python3 /opt/mplay/mplay_relay.py --port 7777
Restart=always
RestartSec=3
User=nobody
StateDirectory=mplay
Environment=MPLAY_STATS_DIR=/var/lib/mplay
Environment=TZ=Asia/Ho_Chi_Minh
Environment=MPLAY_STATS_WEB=/var/www/mplay/tk-TOKEN_HERE

[Install]
WantedBy=multi-user.target
UNIT
sed -i "s/TOKEN_HERE/$TOKEN/" /etc/systemd/system/mplay-relay.service
systemctl daemon-reload
systemctl enable mplay-relay
systemctl restart mplay-relay

echo "==> Cài nơi để file tải thẳng (thư mục /var/www/mplay/files)…"
mkdir -p /var/www/mplay/files /var/www/mplay/anh /var/www/mplay/games /var/www/mplay/live
# Máy chủ (chạy dưới tài khoản nobody) ghi danh sách phòng đang mở vào đây: /live/rooms.json
chown nobody /var/www/mplay/live
echo '{"server":"mplay","ok":true}' > /var/www/mplay/status.json
cat > /etc/nginx/sites-available/mplay <<'SITE'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    root /var/www/mplay;
    charset utf-8;
    location /files/ { autoindex on; }
    location /anh/ { autoindex on; autoindex_format json; }
    location /live/ { add_header Cache-Control "no-store"; add_header Access-Control-Allow-Origin "*"; }
    # games: the TV asks every time whether a file changed (cheap), so a VPS update shows at once
    location /games/ { add_header Cache-Control "no-cache"; try_files $uri $uri/ =404; }
    location /ws/ {
        proxy_pass http://127.0.0.1:7778;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
    }
    location / { try_files $uri $uri/ =404; }
}
SITE
ln -sf /etc/nginx/sites-available/mplay /etc/nginx/sites-enabled/mplay
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx
systemctl reload nginx || systemctl restart nginx

echo "==> Mở cổng tường lửa…"
ufw allow 22/tcp
ufw allow 7777/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

IP=$(curl -fsS https://api.ipify.org || hostname -I | awk '{print $1}')
echo
echo "================ XONG ================"
systemctl is-active mplay-relay >/dev/null && echo "Máy chủ chơi online: ĐANG CHẠY  ->  $IP (cổng 7777)" || echo "Máy chủ chơi online: LỖI"
systemctl is-active nginx >/dev/null && echo "Link tải file:       http://$IP/files/" || echo "Nginx: LỖI"
echo "Xem may da cai Mplay (mo tren dien thoai):  http://$IP/tk-$TOKEN/"
echo "Gop y nguoi choi (doc, tra loi, sua, xoa):    http://$IP/tk-$TOKEN/gopy.html"
echo "======================================"
