#!/usr/bin/env bash
# Cài đặt Agent chạy VĨNH VIỄN 24/7 trên máy Linux cá nhân hoặc Oracle Cloud Always-Free VM
# Chi phí: 0 đồng — Không tốn hạn mức Antigravity — Không bị giới hạn 2,000 phút/tháng của GitHub Private repo!
#
# Cách dùng:
#   bash scripts/autopilot/install-local-forever.sh [--install-systemd | --install-cron | --run-once]
#
# Biến môi trường tùy chọn (đặt trong .env.autopilot, file này đã nằm trong .gitignore):
#   GEMINI_API_KEY=...       (Miễn phí từ Google AI Studio — tạo kịch bản + chấm Vision QA)
#   GROQ_API_KEY=...         (Miễn phí từ console.groq.com — dự phòng 1)
#   OPENROUTER_API_KEY=...   (Miễn phí từ openrouter.ai :free — dự phòng 2)
#   OLLAMA_URL=...           (Tùy chọn: http://127.0.0.1:11434 nếu chạy model offline hoàn toàn)
#   YT_CLIENT_ID=... YT_CLIENT_SECRET=... YT_REFRESH_TOKEN=... (Hẹn lịch đăng YouTube tự động)
#   (Nếu không đặt bất kỳ API key nào, agent vẫn chạy vĩnh viễn từ kho script-bank-100 + CPU QA + VieNeu-TTS!)

set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$REPO_DIR/.env.autopilot"
RUNNER="$REPO_DIR/scripts/autopilot/run-forever-tick.sh"
MODE="${1:---install-cron}"

cat > "$RUNNER" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
export TZ="Asia/Ho_Chi_Minh"
export BEAN_GL="${BEAN_GL:-swangle}"
export BEAN_CONCURRENCY="${BEAN_CONCURRENCY:-2}"
export ENABLE_FREE_VISION_QA="${ENABLE_FREE_VISION_QA:-true}"

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STATE_DIR="$REPO_DIR/state"
LOG_DIR="$STATE_DIR/logs"
LOG_FILE="$LOG_DIR/forever-agent.log"
LOCK_FILE="$STATE_DIR/forever-agent.lock"
mkdir -p "$LOG_DIR"

if [[ -f "$REPO_DIR/.env.autopilot" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$REPO_DIR/.env.autopilot"
  set +a
fi

# Auto-rotate log > 10 MB so disk never fills up over years of continuous operation
if [[ -f "$LOG_FILE" ]] && (( $(stat -c%s "$LOG_FILE" 2>/dev/null || echo 0) > 10485760 )); then
  mv -f "$LOG_FILE" "${LOG_FILE}.1"
fi

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  exit 0
fi

cd "$REPO_DIR"
# Fast 1-second guard checks if buffer needs a new video before burning any CPU
SHOULD_RUN=$(node -e '
  import("./scripts/autopilot/studio-guard.mjs").then(m => {
    const r = m.evaluateGuard({ eventName: "schedule" });
    console.log(r.should_run);
  });
')
if [[ "$SHOULD_RUN" != "true" ]]; then
  exit 0
fi

ARGS=("--genre=auto" "--slot=auto")
if [[ -z "${YT_CLIENT_ID:-}" || -z "${YT_CLIENT_SECRET:-}" || -z "${YT_REFRESH_TOKEN:-}" ]]; then
  ARGS+=("--skip-upload")
fi

echo "===== [$(date '+%Y-%m-%d %H:%M:%S %Z')] FOREVER ZERO-COST AGENT START =====" >> "$LOG_FILE"
nice -n 10 npm run agent:zero -- "${ARGS[@]}" >> "$LOG_FILE" 2>&1 || {
  echo "⚠️ Tick gặp lỗi — sẽ tự động retry ở chu kỳ kế tiếp (checkpoint chunk-render được giữ nguyên)." >> "$LOG_FILE"
}
EOF
chmod +x "$RUNNER"

if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<'EOF'
# Đặt API key miễn phí (tùy chọn) — bỏ trống vẫn chạy 0-VND với script-bank-100 + VieNeu-TTS + CPU QA
# GEMINI_API_KEY=
# GROQ_API_KEY=
# OPENROUTER_API_KEY=
# OLLAMA_URL=http://127.0.0.1:11434
# YT_CLIENT_ID=
# YT_CLIENT_SECRET=
# YT_REFRESH_TOKEN=
EOF
fi

case "$MODE" in
  --run-once)
    exec "$RUNNER"
    ;;
  --install-systemd)
    mkdir -p "$HOME/.config/systemd/user"
    cat > "$HOME/.config/systemd/user/moitoi-forever-agent.service" <<EOF
[Unit]
Description=Mỗi Tối Một Chuyện 0-VND Forever Shorts Agent (Zero Antigravity Quota)

[Service]
Type=oneshot
WorkingDirectory=$REPO_DIR
ExecStart=$RUNNER
Nice=10
EOF
    cat > "$HOME/.config/systemd/user/moitoi-forever-agent.timer" <<EOF
[Unit]
Description=Run Mỗi Tối Một Chuyện 0-VND Agent every 3 hours forever

[Timer]
OnBootSec=2min
OnUnitActiveSec=3h
Persistent=true

[Install]
WantedBy=timers.target
EOF
    systemctl --user daemon-reload
    systemctl --user enable --now moitoi-forever-agent.timer
    echo "✅ Đã cài systemd user timer chạy vĩnh viễn mỗi 3 giờ (0 đồng, 0 Antigravity quota)!"
    ;;
  --install-cron|*)
    CRON_LINE="19 */3 * * * $RUNNER"
    (crontab -l 2>/dev/null | grep -v "run-forever-tick.sh" || true; echo "@reboot $RUNNER"; echo "$CRON_LINE") | crontab -
    echo "✅ Đã cài crontab chạy vĩnh viễn mỗi 3 giờ + tự chạy lại sau reboot (0 đồng, 0 Antigravity quota)!"
    echo "   File env tùy chọn: $ENV_FILE"
    echo "   Log vận hành:      $REPO_DIR/state/logs/forever-agent.log"
    ;;
esac
