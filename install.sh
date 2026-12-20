#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# SPDX-FileCopyrightText: 2026 Jire
#
# Installs, updates or removes the SnapAssist GNOME Shell extension for
# the current user. No root needed.
#
#   curl -fsSL https://raw.githubusercontent.com/oscaragredav/Snap-Assist-for-Linux/main/install.sh | bash
#   wget -qO- https://raw.githubusercontent.com/oscaragredav/Snap-Assist-for-Linux/main/install.sh | bash
#
# Options (append after "bash -s --"):
#   --uninstall        remove the extension and the CLI (and turn back on any
#                      tiling extension this installer turned off)
#   --version vX       install a specific release instead of the latest
#   --zip FILE         install from a local zip (as built by scripts/build.sh)
#   --keep-conflicts   don't turn off other tiling extensions
#   --remove-legacy    remove the old Python daemon (systemd unit, files)
#   --help             show this help
#
# Also installs the `snapassist` command into ~/.local/bin.

set -euo pipefail

REPO="oscaragredav/Snap-Assist-for-Linux"
UUID="snapassist@oscaragredav"
NAME="SnapAssist"
ZIP_NAME="$UUID.shell-extension.zip"
MIN_SHELL=46
EXT_ROOT="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions"
EXT_DIR="$EXT_ROOT/$UUID"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
BIN_DIR="${SNAPASSIST_BIN_HOME:-$HOME/.local/bin}"
# Helper files: the hot-load script and the list of extensions we turned off.
# (Not ~/.local/share/snapassist: that was the old Python daemon's folder.)
HELPER_DIR="$DATA_HOME/snapassist-tools"
DISABLED_LIST="$HELPER_DIR/disabled-extensions"
RAW_URL="https://raw.githubusercontent.com/$REPO"
CLI_TAR="snapassist-cli.tar.gz"
SELF="${BASH_SOURCE[0]:-}"
# Repo root when run from a clone (empty when piped from curl).
REPO_DIR=""
if [ -n "$SELF" ] && [ -f "$SELF" ]; then
    _d=$(cd "$(dirname "$SELF")" && pwd)
    if [ -f "$_d/scripts/build.sh" ] && [ -f "$_d/extension/metadata.json" ]; then REPO_DIR="$_d"; fi
fi

# Extensions that also take over edge snapping or the Super+Arrow keys.
CONFLICTS=(
    tiling-assistant@ubuntu.com
    tiling-assistant@leleat-on-github
    tilingshell@ferrarodomenico.com
    window-snapping@jire.github.io
    pop-shell@system76.com
    forge@jmmaranan.com
    wintile@nowsci.com
    gTile@vibou
    snaptile@muse83
)

if [ -t 1 ]; then
    BOLD=$'\e[1m' GREEN=$'\e[32m' YELLOW=$'\e[33m' RED=$'\e[31m' RESET=$'\e[0m'
else
    BOLD='' GREEN='' YELLOW='' RED='' RESET=''
fi
info() { printf '%s==>%s %s\n' "$BOLD$GREEN" "$RESET" "$*"; }
warn() { printf '%swarning:%s %s\n' "$BOLD$YELLOW" "$RESET" "$*" >&2; }
die()  { printf '%serror:%s %s\n' "$BOLD$RED" "$RESET" "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

download() { # url dest
    if have curl; then
        curl -fsSL --retry 3 -o "$2" "$1"
    elif have wget; then
        wget -q -O "$2" "$1"
    else
        die "need curl or wget to download the extension"
    fi
}

extract() { # zip destdir
    if have unzip; then
        unzip -qo "$1" -d "$2"
    elif have bsdtar; then
        bsdtar -xf "$1" -C "$2"
    elif have python3; then
        python3 -c 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])' "$1" "$2"
    else
        die "need gnome-extensions, unzip, bsdtar or python3 to unpack the extension"
    fi
}

enabled_list() { gsettings get org.gnome.shell enabled-extensions 2>/dev/null || echo "[]"; }
is_enabled() { [[ "$(enabled_list)" == *"'$1'"* ]]; }

enable_uuid() {
    # gnome-extensions enable talks to the running shell, which on Wayland
    # does not see newly installed extensions until the next login, so also
    # write the setting directly.
    gnome-extensions enable "$1" >/dev/null 2>&1 || true
    local current
    current=$(enabled_list)
    if [[ "$current" != *"'$1'"* ]]; then
        if [[ "$current" == "@as []" || "$current" == "[]" ]]; then
            gsettings set org.gnome.shell enabled-extensions "['$1']"
        else
            gsettings set org.gnome.shell enabled-extensions "${current%]}, '$1']"
        fi
    fi
}

disable_uuid() {
    gnome-extensions disable "$1" >/dev/null 2>&1 || true
    local current
    current=$(enabled_list)
    if [[ "$current" == *"'$1'"* ]]; then
        current=${current//", '$1'"/}
        current=${current//"'$1', "/}
        current=${current//"'$1'"/}
        gsettings set org.gnome.shell enabled-extensions "$current"
    fi
}

turn_off_conflicts() {
    local uuid off=()
    for uuid in "${CONFLICTS[@]}"; do
        if is_enabled "$uuid"; then
            disable_uuid "$uuid"
            off+=("$uuid")
        fi
    done
    [ ${#off[@]} -gt 0 ] || return 0
    mkdir -p "$HELPER_DIR"
    printf '%s\n' "${off[@]}" >> "$DISABLED_LIST"
    sort -u -o "$DISABLED_LIST" "$DISABLED_LIST"
    info "Turned off ${#off[@]} other tiling extension(s), which would fight over the same drags and keys:"
    for uuid in "${off[@]}"; do echo "    $uuid"; done
    echo "  Uninstalling SnapAssist with this script turns them back on."
}

restore_conflicts() {
    [ -f "$DISABLED_LIST" ] || return 0
    local uuid
    while IFS= read -r uuid; do
        [ -n "$uuid" ] || continue
        enable_uuid "$uuid"
        echo "  Turned $uuid back on."
    done < "$DISABLED_LIST"
    rm -f "$DISABLED_LIST"
}

reload_hint() {
    if [ "${XDG_SESSION_TYPE:-}" = "x11" ]; then
        echo "  Restart GNOME Shell to load it: press Alt+F2, type r, press Enter."
    else
        echo "  Log out and back in to load it (GNOME on Wayland only loads new extensions at login)."
        echo "  To load it right now instead, run: snapassist reload"
    fi
}

# Installs the `snapassist` command and the hot-load helper. They are not part
# of the extension zip, so they come from the clone, the release tarball, or
# raw.githubusercontent.com, in that order.
install_cli() {
    local ref="main" tarurl
    [ "$VERSION" = latest ] || ref="$VERSION"
    mkdir -p "$HELPER_DIR" "$BIN_DIR" "$tmp/cli"
    if [ -n "$REPO_DIR" ] && [ -f "$REPO_DIR/bin/snapassist" ]; then
        install -m 0755 "$REPO_DIR/bin/snapassist" "$BIN_DIR/snapassist"
        cp "$REPO_DIR/scripts/hot-load.js" "$HELPER_DIR/hot-load.js"
        cp "$REPO_DIR/install.sh" "$HELPER_DIR/install.sh"
    else
        if [ "$VERSION" = latest ]; then
            tarurl="https://github.com/$REPO/releases/latest/download/$CLI_TAR"
        else
            tarurl="https://github.com/$REPO/releases/download/$VERSION/$CLI_TAR"
        fi
        if download "$tarurl" "$tmp/$CLI_TAR" 2>/dev/null && tar -xzf "$tmp/$CLI_TAR" -C "$tmp/cli" 2>/dev/null \
            && [ -f "$tmp/cli/snapassist" ]; then
            install -m 0755 "$tmp/cli/snapassist" "$BIN_DIR/snapassist"
            [ ! -f "$tmp/cli/hot-load.js" ] || cp "$tmp/cli/hot-load.js" "$HELPER_DIR/hot-load.js"
            [ ! -f "$tmp/cli/install.sh" ] || cp "$tmp/cli/install.sh" "$HELPER_DIR/install.sh"
        elif download "$RAW_URL/$ref/bin/snapassist" "$tmp/cli/snapassist" 2>/dev/null; then
            install -m 0755 "$tmp/cli/snapassist" "$BIN_DIR/snapassist"
            download "$RAW_URL/$ref/scripts/hot-load.js" "$HELPER_DIR/hot-load.js" 2>/dev/null \
                || warn "couldn't download the optional reload helper"
            download "$RAW_URL/$ref/install.sh" "$HELPER_DIR/install.sh" 2>/dev/null || true
        else
            warn "couldn't download the snapassist command; the extension itself is installed"
            return 0
        fi
    fi
    case ":$PATH:" in
        *":$BIN_DIR:"*) ;;
        *) warn "$BIN_DIR is not on your PATH; add it to run \`snapassist\` directly" ;;
    esac
}

# Leftovers of the old Python daemon (stable/test channels). Only ever removed
# with --remove-legacy.
legacy_paths() {
    local p
    for p in "$DATA_HOME/snapassist" "$DATA_HOME/snapassist-test" "$DATA_HOME/snapassist-backups" \
             "$CONFIG_HOME/snapassist" "$CONFIG_HOME/snapassist-test" \
             "$CONFIG_HOME/systemd/user/snapassist.service" "$CONFIG_HOME/systemd/user/snapassist-test.service" \
             "$BIN_DIR/snapassist-channel" "$BIN_DIR/snapassist-manage" \
             "$BIN_DIR/snapassist-status" "$BIN_DIR/snapassist-doctor" \
             "$EXT_ROOT/snapassist-test@oscaragredav"; do
        if [ -e "$p" ] || [ -L "$p" ]; then echo "$p"; fi
    done
}

legacy_check() {
    local found p unit
    found=$(legacy_paths)
    [ -n "$found" ] || return 0
    if [ "$REMOVE_LEGACY" -eq 1 ]; then
        if have systemctl && [ "${SNAPASSIST_SKIP_SYSTEMD:-0}" != 1 ]; then
            for unit in snapassist.service snapassist-test.service; do
                [ -f "$CONFIG_HOME/systemd/user/$unit" ] || continue
                systemctl --user disable --now "$unit" >/dev/null 2>&1 || true
            done
        fi
        disable_uuid "snapassist-test@oscaragredav"
        while IFS= read -r p; do rm -rf -- "$p"; done <<< "$found"
        if have systemctl && [ "${SNAPASSIST_SKIP_SYSTEMD:-0}" != 1 ]; then
            systemctl --user daemon-reload >/dev/null 2>&1 || true
        fi
        info "Removed the old Python daemon:"
        echo "$found" | sed 's/^/    /'
    else
        warn "found leftovers of the old Python daemon (it can fight the extension over windows):"
        echo "$found" | sed 's/^/    /' >&2
        warn "run again with --remove-legacy to stop and remove them (nothing is deleted without it)"
    fi
}

uninstall() {
    disable_uuid "$UUID"
    if have gnome-extensions; then gnome-extensions uninstall "$UUID" >/dev/null 2>&1 || true; fi
    rm -rf "$EXT_DIR"
    rm -f "$BIN_DIR/snapassist"
    info "Removed $UUID and the snapassist command."
    restore_conflicts
    rm -rf "$HELPER_DIR"
    legacy_check
    echo "  GNOME's own edge tiling and shortcuts come back as soon as the extension is turned off;"
    echo "  the extension itself stays active in the current session until you log out."
    exit 0
}

# ---------------------------------------------------------------------------

VERSION="latest"
LOCAL_ZIP=""
ACTION=""
KEEP_CONFLICTS=0
REMOVE_LEGACY=0
while [ $# -gt 0 ]; do
    case "$1" in
        --uninstall) ACTION=uninstall ;;
        --version) VERSION="${2:?--version needs a tag, e.g. v2.0.0}"; shift ;;
        --zip) LOCAL_ZIP="${2:?--zip needs a file}"; shift ;;
        --keep-conflicts) KEEP_CONFLICTS=1 ;;
        --remove-legacy) REMOVE_LEGACY=1 ;;
        -h|--help)
            cat <<'USAGE'
Usage: install.sh [--uninstall] [--version vX] [--zip FILE] [--keep-conflicts]
                  [--remove-legacy] [--help]
  (no options)       install or update to the latest release, plus the
                     `snapassist` command in ~/.local/bin
  --uninstall        remove the extension and the command (turns back on
                     tiling extensions this script turned off)
  --version vX       install a specific release tag
  --zip FILE         install from a local zip built by scripts/build.sh
  --keep-conflicts   leave other tiling extensions (Tiling Assistant, …) on
  --remove-legacy    stop and remove the old Python daemon (systemd unit and
                     files); never done unless you pass this flag
USAGE
            exit 0 ;;
        *) printf "%serror:%s unknown option: %s (try --help)\n" "$BOLD$RED" "$RESET" "$1" >&2; exit 2 ;;
    esac
    shift
done

[ "$(id -u)" -ne 0 ] || die "run this as your normal user, not with sudo (it installs into your home folder)"
have gsettings || die "gsettings not found; is this a GNOME desktop?"

if [ -n "$ACTION" ]; then
    uninstall
fi

shell_major=""
if have gnome-shell; then
    shell_major=$(gnome-shell --version 2>/dev/null | grep -oE '[0-9]+' | head -n1 || true)
    if [ -n "$shell_major" ] && [ "$shell_major" -lt "$MIN_SHELL" ]; then
        die "GNOME Shell $shell_major is too old; version $MIN_SHELL or newer is required"
    fi
else
    warn "gnome-shell not found on PATH; installing anyway"
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

if [ -n "$LOCAL_ZIP" ]; then
    [ -f "$LOCAL_ZIP" ] || die "zip not found: $LOCAL_ZIP"
    cp "$LOCAL_ZIP" "$tmp/$ZIP_NAME"
else
    if [ "$VERSION" = latest ]; then
        url="https://github.com/$REPO/releases/latest/download/$ZIP_NAME"
    else
        url="https://github.com/$REPO/releases/download/$VERSION/$ZIP_NAME"
    fi
    info "Downloading $url"
    if ! download "$url" "$tmp/$ZIP_NAME" 2>/dev/null; then
        if [ -n "$REPO_DIR" ]; then
            warn "no release available; building the zip from this clone"
            (cd "$REPO_DIR" && bash scripts/build.sh >/dev/null) || die "scripts/build.sh failed"
            cp "$REPO_DIR/dist/$ZIP_NAME" "$tmp/$ZIP_NAME"
        else
            die "download failed (is there a release for ${VERSION}? Check https://github.com/$REPO/releases)"
        fi
    fi
fi

was_installed=0
[ -d "$EXT_DIR" ] && was_installed=1

if have gnome-extensions && gnome-extensions install --force "$tmp/$ZIP_NAME" 2>/dev/null; then
    :
else
    rm -rf "$EXT_DIR"
    mkdir -p "$EXT_DIR"
    extract "$tmp/$ZIP_NAME" "$EXT_DIR"
fi
[ -f "$EXT_DIR/metadata.json" ] || die "install failed: $EXT_DIR/metadata.json is missing"

# gnome-extensions compiles the settings schema itself; a plain unzip doesn't.
if [ ! -f "$EXT_DIR/schemas/gschemas.compiled" ]; then
    have glib-compile-schemas || die "glib-compile-schemas not found; install your distro's glib2 tools and run this again"
    glib-compile-schemas "$EXT_DIR/schemas"
fi

enable_uuid "$UUID"
install_cli
legacy_check
[ "$KEEP_CONFLICTS" -eq 1 ] || turn_off_conflicts

if [ "$(gsettings get org.gnome.shell disable-user-extensions 2>/dev/null)" = "true" ]; then
    warn "user extensions are switched off on this system. Turn them on in the Extensions app,"
    warn "or run: gsettings set org.gnome.shell disable-user-extensions false"
fi

if [ -n "$shell_major" ] && ! grep -q "\"$shell_major\"" "$EXT_DIR/metadata.json"; then
    warn "this release isn't marked as supporting GNOME $shell_major yet, so GNOME may refuse to load it."
    warn "Check https://github.com/$REPO/releases for a newer one."
fi

if [ "$was_installed" -eq 1 ]; then
    info "Updated $NAME in $EXT_DIR"
else
    info "Installed $NAME to $EXT_DIR"
fi
reload_hint
echo "  Then drag any window to a screen edge or corner, or press Super + arrow keys."
echo "  Settings: open the Extensions app, or run: snapassist prefs"
echo "  Help:     snapassist --help   (status, doctor, layouts, shortcuts, reload…)"
echo
echo "  Based on Window Snapping by Jire (GPL-2.0-or-later). Repo: https://github.com/$REPO"
