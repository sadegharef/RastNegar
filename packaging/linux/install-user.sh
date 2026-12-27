#!/bin/sh
set -eu

# Zero-root single-command local installer for RastNegar on Linux.
# Installs binary, .desktop entry, shared-mime-info XML, app icons, and
# custom .md MIME icons into XDG user directories (~/.local/...).
#
# Usage:
#   ./packaging/linux/install-user.sh
#   BIN_PATH=/path/to/rastnegar ./packaging/linux/install-user.sh
#   ./packaging/linux/install-user.sh --uninstall

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)

BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"
APPS_DIR="$DATA_DIR/applications"
MIME_DIR="$DATA_DIR/mime"
ICON_DIR="$DATA_DIR/icons/hicolor"

refresh_caches() {
    if command -v update-desktop-database >/dev/null 2>&1; then
        update-desktop-database -q "$APPS_DIR" >/dev/null 2>&1 || true
    fi
    if command -v update-mime-database >/dev/null 2>&1; then
        update-mime-database "$MIME_DIR" >/dev/null 2>&1 || true
    fi
    if command -v gtk-update-icon-cache >/dev/null 2>&1; then
        gtk-update-icon-cache -q -t -f "$ICON_DIR" >/dev/null 2>&1 || true
    fi
}

if [ "${1:-}" = "--uninstall" ]; then
    rm -f \
        "$BIN_DIR/rastnegar" \
        "$APPS_DIR/rastnegar.desktop" \
        "$MIME_DIR/packages/rastnegar-markdown.xml" \
        "$ICON_DIR/512x512/apps/rastnegar.png" \
        "$ICON_DIR/256x256/apps/rastnegar.png" \
        "$ICON_DIR/128x128/apps/rastnegar.png" \
        "$ICON_DIR/256x256/mimetypes/text-markdown.png" \
        "$ICON_DIR/256x256/mimetypes/rastnegar-markdown.png" \
        "$ICON_DIR/256x256/mimetypes/text-x-markdown.png"
    refresh_caches
    echo "Uninstalled RastNegar from $HOME/.local."
    exit 0
fi

BIN_PATH="${BIN_PATH:-}"
if [ -z "$BIN_PATH" ]; then
    if [ -f "$REPO_ROOT/target/release/rastnegar" ]; then
        BIN_PATH="$REPO_ROOT/target/release/rastnegar"
    elif [ -f "$SCRIPT_DIR/rastnegar" ]; then
        BIN_PATH="$SCRIPT_DIR/rastnegar"
    else
        echo "Error: RastNegar binary not found. Build with 'cargo build --release' or set BIN_PATH." >&2
        exit 1
    fi
fi

APP_ICON_SRC="$REPO_ROOT/assets/branding/app-icon-512.png"
MD_ICON_SRC="$REPO_ROOT/assets/branding/markdown-file-256.png"
DESKTOP_SRC="$SCRIPT_DIR/rastnegar.desktop"
MIME_XML_SRC="$SCRIPT_DIR/rastnegar-markdown.xml"

for req in "$BIN_PATH" "$APP_ICON_SRC" "$MD_ICON_SRC" "$DESKTOP_SRC" "$MIME_XML_SRC"; do
    if [ ! -f "$req" ]; then
        echo "Error: required file not found: $req" >&2
        exit 1
    fi
done

resize_png() {
    src="$1"
    dst="$2"
    size="$3"

    mkdir -p "$(dirname -- "$dst")"
    if command -v python3 >/dev/null 2>&1 && python3 -c "from PIL import Image" >/dev/null 2>&1; then
        python3 - "$src" "$dst" "$size" <<'PY'
import sys
from PIL import Image
src, dst, size = sys.argv[1], sys.argv[2], int(sys.argv[3])
img = Image.open(src).convert("RGBA")
if img.size != (size, size):
    img = img.resize((size, size), Image.Resampling.LANCZOS)
img.save(dst, format="PNG", optimize=True)
PY
    elif command -v magick >/dev/null 2>&1; then
        magick "$src" -resize "${size}x${size}" "$dst"
    elif command -v convert >/dev/null 2>&1; then
        convert "$src" -resize "${size}x${size}" "$dst"
    else
        cp "$src" "$dst"
    fi
    chmod 0644 "$dst"
}

mkdir -p \
    "$BIN_DIR" \
    "$APPS_DIR" \
    "$MIME_DIR/packages" \
    "$ICON_DIR/512x512/apps" \
    "$ICON_DIR/256x256/apps" \
    "$ICON_DIR/128x128/apps" \
    "$ICON_DIR/256x256/mimetypes"

cp "$BIN_PATH" "$BIN_DIR/rastnegar"
chmod 0755 "$BIN_DIR/rastnegar"

cp "$DESKTOP_SRC" "$APPS_DIR/rastnegar.desktop"
chmod 0644 "$APPS_DIR/rastnegar.desktop"

cp "$MIME_XML_SRC" "$MIME_DIR/packages/rastnegar-markdown.xml"
chmod 0644 "$MIME_DIR/packages/rastnegar-markdown.xml"

resize_png "$APP_ICON_SRC" "$ICON_DIR/512x512/apps/rastnegar.png" 512
resize_png "$APP_ICON_SRC" "$ICON_DIR/256x256/apps/rastnegar.png" 256
resize_png "$APP_ICON_SRC" "$ICON_DIR/128x128/apps/rastnegar.png" 128

resize_png "$MD_ICON_SRC" "$ICON_DIR/256x256/mimetypes/text-markdown.png" 256
cp "$ICON_DIR/256x256/mimetypes/text-markdown.png" "$ICON_DIR/256x256/mimetypes/rastnegar-markdown.png"
chmod 0644 "$ICON_DIR/256x256/mimetypes/rastnegar-markdown.png"
cp "$ICON_DIR/256x256/mimetypes/text-markdown.png" "$ICON_DIR/256x256/mimetypes/text-x-markdown.png"
chmod 0644 "$ICON_DIR/256x256/mimetypes/text-x-markdown.png"

refresh_caches

echo "Installed RastNegar for current user:"
echo "  Binary : $BIN_DIR/rastnegar"
echo "  Desktop: $APPS_DIR/rastnegar.desktop"
echo "  MIME   : $MIME_DIR/packages/rastnegar-markdown.xml"
echo "  Icons  : $ICON_DIR"

case ":${PATH:-}:" in
    *":$BIN_DIR:"*) ;;
    *)
        echo "Note: $BIN_DIR is not in your PATH. Add it to your shell profile to run 'rastnegar' directly."
        ;;
esac
