#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
# SPDX-FileCopyrightText: 2026 Jire
#
# Builds, reproducibly, into dist/:
#   <uuid>.shell-extension.zip   the extension (GitHub release + extensions.gnome.org)
#   snapassist-cli.tar.gz        the `snapassist` command, hot-load.js and install.sh
#                                (release asset used by install.sh; not in the zip)
# Install the result with:  ./install.sh --zip dist/*.shell-extension.zip
#
# The compiled settings schema is left out on purpose: GNOME 44 and later
# compile it when the extension is installed (and install.sh does too).
# Output is deterministic: sorted entries, fixed timestamps (SOURCE_DATE_EPOCH,
# defaulting to the last commit date, else 2026-01-01).
set -euo pipefail
cd "$(dirname "$0")/.."

uuid=$(python3 -c 'import json; print(json.load(open("extension/metadata.json"))["uuid"])')
out="dist/$uuid.shell-extension.zip"
cli="dist/snapassist-cli.tar.gz"
epoch="${SOURCE_DATE_EPOCH:-$(git log -1 --format=%ct 2>/dev/null || echo 1767225600)}"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

mkdir -p "$stage/ext" "$stage/cli" dist
cp -r extension/. "$stage/ext/"
rm -f "$stage/ext/schemas/gschemas.compiled"
cp bin/snapassist "$stage/cli/snapassist"
cp scripts/hot-load.js install.sh "$stage/cli/"
rm -f "$out" "$cli"

# Stage files all get the same mtime, so zip/tar output is stable.
find "$stage" -exec touch -h -d "@$epoch" {} +

python3 - "$stage/ext" "$out" "$epoch" <<'PY'
import os, sys, time, zipfile
stage, out, epoch = sys.argv[1], sys.argv[2], int(sys.argv[3])
date = time.gmtime(max(epoch, 315532800))[:6]   # zip can't store dates before 1980
names = []
for root, _, files in os.walk(stage):
    for f in files:
        names.append(os.path.relpath(os.path.join(root, f), stage))
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for name in sorted(names):
        info = zipfile.ZipInfo(name, date)
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        with open(os.path.join(stage, name), 'rb') as fh:
            z.writestr(info, fh.read())
PY

tar --sort=name --owner=0 --group=0 --numeric-owner --mtime="@$epoch" \
    -C "$stage/cli" -cf - . | gzip -n > "$cli"

if unzip -l "$out" | grep -q 'gschemas.compiled'; then
    echo "error: compiled schema leaked into $out" >&2; exit 1
fi
echo "$out"
echo "$cli"
