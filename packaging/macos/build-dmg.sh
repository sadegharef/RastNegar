#!/bin/sh
set -eu

# Assemble RastNegar.app, generate AppIcon.icns and MarkdownFile.icns from
# assets/branding/, ad-hoc sign the bundle, and package dist-pkg/RastNegar-macOS.dmg.
# Must be run on macOS (sips, iconutil, codesign, hdiutil).
#
# Optional environment overrides:
#   BIN_PATH   Path to release binary (default: target/release/rastnegar)
#   VERSION    Bundle version (default: read from crates/rastnegar-app/Cargo.toml)
#   OUT_DIR    Output directory (default: dist-pkg)

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd)

BIN_PATH="${BIN_PATH:-$REPO_ROOT/target/release/rastnegar}"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/dist-pkg}"

APP_ICON_SRC="$REPO_ROOT/assets/branding/app-icon-512.png"
MD_ICON_SRC="$REPO_ROOT/assets/branding/markdown-file-256.png"
PLIST_SRC="$SCRIPT_DIR/Info.plist"

if [ "$(uname -s)" != "Darwin" ]; then
    echo "Error: build-dmg.sh must be run on macOS (Darwin)." >&2
    exit 1
fi

for tool in sips iconutil codesign hdiutil; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        echo "Error: required macOS tool not found: $tool" >&2
        exit 1
    fi
done

if [ -z "${VERSION:-}" ]; then
    VERSION=$(awk -F'"' '/^version[[:space:]]*=/ { print $2; exit }' "$REPO_ROOT/crates/rastnegar-app/Cargo.toml")
fi

if [ -z "$VERSION" ]; then
    echo "Error: could not determine version from crates/rastnegar-app/Cargo.toml" >&2
    exit 1
fi

for req in "$BIN_PATH" "$APP_ICON_SRC" "$MD_ICON_SRC" "$PLIST_SRC"; do
    if [ ! -f "$req" ]; then
        echo "Error: required file not found: $req" >&2
        exit 1
    fi
done

make_icns() {
    src_png="$1"
    out_icns="$2"
    work_dir="$3"
    iconset_dir="$work_dir/$(basename -- "$out_icns" .icns).iconset"

    rm -rf "$iconset_dir"
    mkdir -p "$iconset_dir"

    sips -s format png -z 16 16     "$src_png" --out "$iconset_dir/icon_16x16.png" >/dev/null
    sips -s format png -z 32 32     "$src_png" --out "$iconset_dir/icon_16x16@2x.png" >/dev/null
    sips -s format png -z 32 32     "$src_png" --out "$iconset_dir/icon_32x32.png" >/dev/null
    sips -s format png -z 64 64     "$src_png" --out "$iconset_dir/icon_32x32@2x.png" >/dev/null
    sips -s format png -z 128 128   "$src_png" --out "$iconset_dir/icon_128x128.png" >/dev/null
    sips -s format png -z 256 256   "$src_png" --out "$iconset_dir/icon_128x128@2x.png" >/dev/null
    sips -s format png -z 256 256   "$src_png" --out "$iconset_dir/icon_256x256.png" >/dev/null
    sips -s format png -z 512 512   "$src_png" --out "$iconset_dir/icon_256x256@2x.png" >/dev/null
    sips -s format png -z 512 512   "$src_png" --out "$iconset_dir/icon_512x512.png" >/dev/null
    sips -s format png -z 1024 1024 "$src_png" --out "$iconset_dir/icon_512x512@2x.png" >/dev/null

    iconutil -c icns "$iconset_dir" -o "$out_icns"
}

WORK_DIR=$(mktemp -d "${TMPDIR:-/tmp}/rastnegar-dmg.XXXXXX")
trap 'rm -rf "$WORK_DIR"' EXIT

DMG_ROOT="$WORK_DIR/dmg-root"
APP_DIR="$DMG_ROOT/RastNegar.app"
CONTENTS_DIR="$APP_DIR/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"

# Copy binary and metadata
cp "$BIN_PATH" "$MACOS_DIR/rastnegar"
chmod 0755 "$MACOS_DIR/rastnegar"

cp "$PLIST_SRC" "$CONTENTS_DIR/Info.plist"
chmod 0644 "$CONTENTS_DIR/Info.plist"

if [ -x /usr/libexec/PlistBuddy ]; then
    /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VERSION" "$CONTENTS_DIR/Info.plist"
    /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $VERSION" "$CONTENTS_DIR/Info.plist"
fi

printf 'APPL????' > "$CONTENTS_DIR/PkgInfo"
chmod 0644 "$CONTENTS_DIR/PkgInfo"

# Generate app and Markdown document .icns files
make_icns "$APP_ICON_SRC" "$RESOURCES_DIR/AppIcon.icns" "$WORK_DIR"
make_icns "$MD_ICON_SRC" "$RESOURCES_DIR/MarkdownFile.icns" "$WORK_DIR"

# Ad-hoc code sign the bundle
codesign --force --deep --sign - "$APP_DIR"
codesign --verify --deep --strict "$APP_DIR"

# Add Applications drop-target symlink
ln -s /Applications "$DMG_ROOT/Applications"

mkdir -p "$OUT_DIR"
OUT_DMG="$OUT_DIR/RastNegar-macOS.dmg"
rm -f "$OUT_DMG"

hdiutil create \
    -volname "RastNegar" \
    -srcfolder "$DMG_ROOT" \
    -ov \
    -format UDZO \
    "$OUT_DMG"

echo "Built: $OUT_DMG"
