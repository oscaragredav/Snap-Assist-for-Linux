#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
#
# Aislated headless GNOME Shell for testing the extension. Never touches the
# live session: private HOME, XDG dirs, D-Bus and keyfile GSettings backend.
#
#   scripts/headless-shell.sh start [WxH ...]   start (default: 1920x1080 2560x1440)
#   scripts/headless-shell.sh eval 'js code'    run JS inside the shell, print result
#   scripts/headless-shell.sh run CMD...        run a command inside the session
#   scripts/headless-shell.sh log               print the shell log
#   scripts/headless-shell.sh stop              stop everything it started
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
T="${SNAPASSIST_TEST_ENV:-/tmp/sa-headless-$(id -u)}"   # keep it short: unix socket limit
UUID="snapassist@oscaragredav"
DISPLAY_NAME="sa-test"

env_setup() {
    export HOME="$T/home" XDG_CONFIG_HOME="$T/config" XDG_DATA_HOME="$T/data"
    export XDG_STATE_HOME="$T/state" XDG_CACHE_HOME="$T/cache" XDG_RUNTIME_DIR="$T/run"
    export GSETTINGS_BACKEND=keyfile
    export WAYLAND_DISPLAY="$DISPLAY_NAME"
    if [[ -f "$T/bus" ]]; then export DBUS_SESSION_BUS_ADDRESS="$(<"$T/bus")"; fi
}

start() {
    [[ ! -f "$T/shell.pid" ]] || { echo "ya iniciado en $T" >&2; exit 1; }
    mkdir -p "$T"/{home,config,data,state,cache} && mkdir -m700 -p "$T/run"
    ( cd "$ROOT" && bash scripts/build.sh >/dev/null )
    local dest="$T/data/gnome-shell/extensions"
    mkdir -p "$dest/$UUID" "$dest/unsafe@test"
    unzip -qo "$ROOT/dist/$UUID.shell-extension.zip" -d "$dest/$UUID"
    glib-compile-schemas "$dest/$UUID/schemas"
    cat >"$dest/unsafe@test/metadata.json" <<'JSON'
{"uuid":"unsafe@test","name":"unsafe","description":"test only","shell-version":["46"]}
JSON
    cat >"$dest/unsafe@test/extension.js" <<'JS'
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
export default class Unsafe extends Extension {
    enable() { global.context.unsafe_mode = true; }
    disable() {}
}
JS
    unset DBUS_SESSION_BUS_ADDRESS
    env_setup
    local out
    out="$(dbus-daemon --session --fork --print-address=1 --print-pid=2 2>"$T/dbus.pid" | head -1)"
    echo "$out" >"$T/bus"; export DBUS_SESSION_BUS_ADDRESS="$out"
    gsettings set org.gnome.shell disable-user-extensions false
    gsettings set org.gnome.shell enabled-extensions "['unsafe@test', '$UUID']"
    gsettings set org.gnome.mutter.wayland xwayland-allow-grabs false 2>/dev/null || true
    local monitors=("$@"); [[ ${#monitors[@]} -gt 0 ]] || monitors=(1920x1080 2560x1440)
    local args=(); for m in "${monitors[@]}"; do args+=(--virtual-monitor "$m"); done
    nohup gnome-shell --headless --wayland --no-x11 --wayland-display "$DISPLAY_NAME" "${args[@]}" \
        >"$T/shell.log" 2>&1 &
    echo $! >"$T/shell.pid"
    for _ in $(seq 1 60); do
        if gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
            --method org.gnome.Shell.Eval '1' 2>/dev/null | grep -q true; then
            echo "listo: $T (extensión $UUID)"; return 0
        fi
        sleep 0.5
    done
    echo "el shell no respondió; mira: $0 log" >&2; exit 1
}

eval_js() {
    env_setup
    gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
        --method org.gnome.Shell.Eval "$1"
}

stop() {
    env_setup
    if [[ -f "$T/shell.pid" ]]; then kill "$(<"$T/shell.pid")" 2>/dev/null || true; fi
    if [[ -f "$T/dbus.pid" ]]; then kill "$(<"$T/dbus.pid")" 2>/dev/null || true; fi
    sleep 1
    [[ "$T" == /tmp/sa-headless-* ]] && rm -rf -- "$T"
}

case "${1:-}" in
    start) shift; start "$@" ;;
    eval) eval_js "${2:?falta código JS}" ;;
    run) shift; env_setup; exec "$@" ;;
    log) cat "$T/shell.log" ;;
    stop) stop ;;
    *) sed -n '3,12p' "$0"; exit 2 ;;
esac
