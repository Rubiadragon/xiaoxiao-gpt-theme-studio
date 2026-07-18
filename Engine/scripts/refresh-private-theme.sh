#!/bin/bash

set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

PORT=9341
while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:-}"; shift 2 ;;
    *) fail "Unknown refresh argument: $1" ;;
  esac
done
case "$PORT" in ''|*[!0-9]*) fail "Invalid port: $PORT" ;; esac
[ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || fail "Port must be between 1024 and 65535."

discover_codex_app
require_macos_runtime
ensure_state_root
verified_cdp_endpoint "$PORT" || fail "Codex 当前没有可安全热更新的本机主题会话，请从小小GPT美化工坊重新应用主题。"
hot_reapply_theme "$PORT" 12000 || fail "主题引擎热更新失败，请点击“应用主题”重试。"
printf '已把运行中的主题引擎更新到 %s。\n' "$SKIN_VERSION"
