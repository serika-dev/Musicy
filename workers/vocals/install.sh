#!/bin/sh
# Install (or update) the worker as a background service for this user.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
home="${VOCALS_HOME:-$HOME/.local/share/musicy-vocals}"
env_file="$HOME/.config/musicy-vocals.env"
unit="$HOME/.config/systemd/user/musicy-vocals.service"

command -v ffmpeg >/dev/null || { echo "ffmpeg is missing"; exit 1; }
[ -f "$env_file" ] || { echo "Put SEPARATION_WORKER_KEY=... in $env_file first"; exit 1; }
chmod 600 "$env_file"

mkdir -p "$home" "$(dirname "$unit")"
[ -d "$home/venv" ] || "${PYTHON:-python3.12}" -m venv "$home/venv"
# /tmp is often memory, and too small to unpack PyTorch in.
mkdir -p "$home/tmp"
TMPDIR="$home/tmp" "$home/venv/bin/pip" install -q -r "$here/requirements.txt"
rm -rf "$home/tmp"
# A copy, so the service doesn't depend on where the repo lives.
cp "$here/worker.py" "$home/worker.py"

cat > "$unit" <<EOF
[Unit]
Description=Musicy vocal removal

[Service]
EnvironmentFile=$env_file
Environment=PYTHONUNBUFFERED=1 VOCALS_HOME=$home
ExecStart=$home/venv/bin/python $home/worker.py
Nice=10
IOSchedulingClass=idle
KillMode=mixed
TimeoutStopSec=30
Restart=on-failure
RestartSec=60

[Install]
WantedBy=default.target
EOF
systemctl --user daemon-reload
systemctl --user enable musicy-vocals
systemctl --user restart musicy-vocals
echo "Running. Log: journalctl --user -u musicy-vocals -f"
