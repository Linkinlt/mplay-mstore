@echo off
chcp 65001 >nul
echo ==== Tao khoa dang nhap VPS (chi can lam 1 lan) ====
if not exist "%USERPROFILE%\.ssh\id_ed25519.pub" ssh-keygen -t ed25519 -N "" -f "%USERPROFILE%\.ssh\id_ed25519"
echo.
echo Nhap mat khau VPS lan cuoi cung (chu khong hien ra, cu go roi Enter):
type "%USERPROFILE%\.ssh\id_ed25519.pub" | ssh root@103.77.172.160 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
echo.
echo XONG. Tu gio vao VPS khong can mat khau nua.
pause
