#!/usr/bin/env bash
# Beanmen Autopilot v13 — 24/7 Cron Watchdog Wrapper ("Mỗi Tối Một Chuyện")
# Install via crontab (runs every 5 minutes + immediately @reboot after 2-hour VM restarts):
#   @reboot     /home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/watchdog.sh
#   */5 * * * * /home/antigravity/beanmen_work/src/beanmen-v41-full/scripts/autopilot/watchdog.sh

set -euo pipefail

export TZ="Asia/Ho_Chi_Minh"
export BEAN_CONCURRENCY=1
export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin:$PATH"

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STATE_DIR="$REPO_DIR/state"
LOG_DIR="$STATE_DIR/logs"
LOG_FILE="$LOG_DIR/autopilot.log"
CRON_LOCK="$STATE_DIR/cron-tick.lock"

mkdir -p "$LOG_DIR"

# Rotate log automatically when > 10 MB so disk never fills up
if [[ -f "$LOG_FILE" ]] && (( $(stat -c%s "$LOG_FILE" 2>/dev/null || echo 0) > 10485760 )); then
  mv -f "$LOG_FILE" "${LOG_FILE}.1"
fi

# Prevent overlapping cron ticks using kernel flock (non-blocking)
exec 9>"$CRON_LOCK"
if ! flock -n 9; then
  exit 0
fi

cd "$REPO_DIR"
nice -n 10 npx tsx scripts/autopilot/orchestrator.ts tick >> "$LOG_FILE" 2>&1
