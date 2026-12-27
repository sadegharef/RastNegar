#!/bin/sh
set -eu

# Build a Debian/Ubuntu (.deb) package for RastNegar with desktop entry,
# shared-mime-info registration, app icons, and custom .md file icons.
#
# Optional environment overrides:
#   BIN_PATH   Path to release binary (default: target/release/rastnegar)
#   VERSION    Package version (default: read from crates/rastnegar-app/Cargo.toml)
#   DEB_ARCH   Debian architecture (default: amd64)
#   OUT_DIR    Output directory (default: dist-pkg)

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)

BIN_PATH="${BIN_PATH:-$REPO_ROOT/target/release/rastnegar}"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/dist-pkg}"
DEB_ARCH="${DEB_ARCH:-amd64}"

APP_ICON_SRC="$REPO_ROOT/assets/branding/app-icon-512.png"
MD_ICON_SRC="$REPO_ROOT/assets/branding/markdown-file-256.png"
DESKTOP_SRC="$SCRIPT_DIR/rastnegar.desktop"
MIME_XML_SRC="$SCRIPT_DIR/rastnegar-markdown.xml"

if [ -z "${VERSION:-}" ]; then
    VERSION=$(awk -F'"' '/^version[[:space:]]*=/ { print $2; exit }' "$REPO_ROOT/crates/rastnegar-app/Cargo.toml")
fi

if [ -z "$VERSION" ]; then
    echo "Error: could not determine package version from crates/rastnegar-app/Cargo.toml" >&2
    exit 1
fi

for req in "$BIN_PATH" "$APP_ICON_SRC" "$MD_ICON_SRC" "$DESKTOP_SRC" "$MIME_XML_SRC"; do
    if [ ! -f "$req" ]; then
        echo "Error: required file not found: $req" >&2
        exit 1
    fi
done

if ! command -v dpkg-deb >/dev/null 2>&1; then
    echo "Error: dpkg-deb is required to build a .deb package." >&2
    exit 1
fi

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
        echo "Warning: neither python3-pil nor ImageMagick found; copying $src to $dst unresized." >&2
        cp "$src" "$dst"
    fi
    chmod 0644 "$dst"
}

STAGE=$(mktemp -d "${TMPDIR:-/tmp}/rastnegar-deb.XXXXXX")
trap 'rm -rf "$STAGE"' EXIT

# Create directory hierarchy
mkdir -p \
    "$STAGE/DEBIAN" \
    "$STAGE/usr/bin" \
    "$STAGE/usr/share/applications" \
    "$STAGE/usr/share/mime/packages" \
    "$STAGE/usr/share/icons/hicolor/512x512/apps" \
    "$STAGE/usr/share/icons/hicolor/256x256/apps" \
    "$STAGE/usr/share/icons/hicolor/128x128/apps" \
    "$STAGE/usr/share/icons/hicolor/256x256/mimetypes"

# Binary, desktop entry, and shared-mime-info XML
cp "$BIN_PATH" "$STAGE/usr/bin/rastnegar"
chmod 0755 "$STAGE/usr/bin/rastnegar"

cp "$DESKTOP_SRC" "$STAGE/usr/share/applications/rastnegar.desktop"
chmod 0644 "$STAGE/usr/share/applications/rastnegar.desktop"

cp "$MIME_XML_SRC" "$STAGE/usr/share/mime/packages/rastnegar-markdown.xml"
chmod 0644 "$STAGE/usr/share/mime/packages/rastnegar-markdown.xml"

# Application icons
resize_png "$APP_ICON_SRC" "$STAGE/usr/share/icons/hicolor/512x512/apps/rastnegar.png" 512
resize_png "$APP_ICON_SRC" "$STAGE/usr/share/icons/hicolor/256x256/apps/rastnegar.png" 256
resize_png "$APP_ICON_SRC" "$STAGE/usr/share/icons/hicolor/128x128/apps/rastnegar.png" 128

# Custom Markdown MIME type icons
resize_png "$MD_ICON_SRC" "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/text-markdown.png" 256
cp "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/text-markdown.png" \
    "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/rastnegar-markdown.png"
chmod 0644 "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/rastnegar-markdown.png"
cp "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/text-markdown.png" \
    "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/text-x-markdown.png"
chmod 0644 "$STAGE/usr/share/icons/hicolor/256x256/mimetypes/text-x-markdown.png"

INSTALLED_SIZE=$(du -sk "$STAGE/usr" | awk '{print $1}')

cat > "$STAGE/DEBIAN/control" <<EOF
Package: rastnegar
Version: ${VERSION}
Section: editors
Priority: optional
Architecture: ${DEB_ARCH}
Installed-Size: ${INSTALLED_SIZE}
Maintainer: RastNegar Project <https://github.com/sadegharef/RastNegar>
Depends: libc6 (>= 2.31), libgcc-s1, libx11-6 | libwayland-client0, libfontconfig1
Recommends: xdg-utils, shared-mime-info, desktop-file-utils
Homepage: https://github.com/sadegharef/RastNegar
Description: Fast pure native Rust Markdown notepad with full RTL Persian support
 RastNegar is a lightweight, privacy-first Markdown reader and editor
 built in pure native Rust and Slint. Includes custom Markdown file icons,
 RTL/LTR bidi support, split view, and bundled Persian typography.
EOF
chmod 0644 "$STAGE/DEBIAN/control"

cat > "$STAGE/DEBIAN/postinst" <<'EOF'
#!/bin/sh
set -e

if [ "$1" = "configure" ] || [ "$1" = "triggered" ]; then
    if command -v update-desktop-database >/dev/null 2>&1; then
        update-desktop-database -q /usr/share/applications || true
    fi
    if command -v update-mime-database >/dev/null 2>&1; then
        update-mime-database /usr/share/mime >/dev/null 2>&1 || true
    fi
    if command -v gtk-update-icon-cache >/dev/null 2>&1; then
        gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
    fi
fi

exit 0
EOF
chmod 0755 "$STAGE/DEBIAN/postinst"

cat > "$STAGE/DEBIAN/postrm" <<'EOF'
#!/bin/sh
set -e

if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
    if command -v update-desktop-database >/dev/null 2>&1; then
        update-desktop-database -q /usr/share/applications || true
    fi
    if command -v update-mime-database >/dev/null 2>&1; then
        update-mime-database /usr/share/mime >/dev/null 2>&1 || true
    fi
    if command -v gtk-update-icon-cache >/dev/null 2>&1; then
        gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
    fi
fi

exit 0
EOF
chmod 0755 "$STAGE/DEBIAN/postrm"

# Ensure safe permissions for all staged directories
find "$STAGE" -type d -exec chmod 0755 {} +

mkdir -p "$OUT_DIR"
OUT_DEB="$OUT_DIR/rastnegar_${VERSION}_${DEB_ARCH}.deb"
rm -f "$OUT_DEB"

if dpkg-deb --help 2>&1 | grep -q -- '--root-owner-group'; then
    dpkg-deb --build --root-owner-group "$STAGE" "$OUT_DEB"
else
    dpkg-deb --build "$STAGE" "$OUT_DEB"
fi

echo "Built: $OUT_DEB"
