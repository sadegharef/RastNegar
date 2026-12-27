#!/bin/sh
set -eu

# RastNegar Web Site Assembler (POSIX / GitHub Actions)
# Builds gitignored `_site/` from `web/` + `assets/{fonts,icons,branding}` with zero Node/npm.

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
REPO_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
SITE_DIR="$REPO_ROOT/_site"
ASSETS_SRC="$REPO_ROOT/assets"
ASSETS_DST="$SITE_DIR/assets"

rm -rf "$SITE_DIR"
mkdir -p "$SITE_DIR"

# Copy web/ contents excluding assembly scripts
for entry in "$SCRIPT_DIR"/*; do
  name="$(basename "$entry")"
  case "$name" in
    assemble.ps1|assemble.sh) continue ;;
  esac
  cp -R "$entry" "$SITE_DIR/$name"
done

# Copy shared repository binary assets (never duplicated inside web/)
mkdir -p "$ASSETS_DST"
for sub in fonts icons branding; do
  if [ ! -d "$ASSETS_SRC/$sub" ]; then
    echo "Error: required asset directory missing: $ASSETS_SRC/$sub" >&2
    exit 1
  fi
  cp -R "$ASSETS_SRC/$sub" "$ASSETS_DST/$sub"
done

# Disable Jekyll on GitHub Pages
touch "$SITE_DIR/.nojekyll"

# Verify critical outputs exist
for rel in \
  index.html \
  landing.css \
  landing.js \
  sw.js \
  robots.txt \
  sitemap.xml \
  llms.txt \
  llms-full.txt \
  .nojekyll \
  shared/tokens.css \
  app/index.html \
  app/app.css \
  app/app.js \
  app/markdown.js \
  app/manifest.webmanifest \
  assets/fonts/Vazirmatn-Regular.ttf \
  assets/fonts/Vazirmatn-Bold.ttf \
  assets/icons/pen.svg \
  assets/branding/app-icon-512.png \
  assets/branding/markdown-file-256.png \
  assets/branding/og-image.png
do
  if [ ! -f "$SITE_DIR/$rel" ]; then
    echo "Error: assembled site is missing required file: $rel" >&2
    exit 1
  fi
done

echo "Assembled _site/ successfully."
