#!/usr/bin/env bash
set -euo pipefail

# Build Pure Native Rust RastNegar for iOS (device + simulator static libs,
# XcodeGen project, and unsigned RastNegar.app archive).
# Run on macOS with Xcode Command Line Tools, Rust iOS targets, and xcodegen.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
IOS_CRATE_MANIFEST="$REPO_ROOT/crates/rastnegar-ios/Cargo.toml"
TARGET_DIR="${CARGO_TARGET_DIR:-$REPO_ROOT/crates/rastnegar-ios/target}"
OUT_DIR="${OUT_DIR:-$REPO_ROOT/dist-pkg}"

echo "==> Checking required tools (rustup, cargo, xcodegen, xcodebuild)"
for cmd in rustup cargo xcodegen xcodebuild; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "Error: '$cmd' is required to build RastNegar for iOS." >&2
    exit 1
  fi
done

echo "==> Ensuring Rust iOS targets are installed"
rustup target add aarch64-apple-ios aarch64-apple-ios-sim

echo "==> Building librastnegar_ios.a for iOS device (aarch64-apple-ios)"
CARGO_TARGET_DIR="$TARGET_DIR" cargo build \
  --manifest-path "$IOS_CRATE_MANIFEST" \
  --release \
  --target aarch64-apple-ios

echo "==> Building librastnegar_ios.a for iOS Simulator (aarch64-apple-ios-sim)"
CARGO_TARGET_DIR="$TARGET_DIR" cargo build \
  --manifest-path "$IOS_CRATE_MANIFEST" \
  --release \
  --target aarch64-apple-ios-sim

echo "==> Staging static libraries into packaging/ios/libs/"
mkdir -p "$SCRIPT_DIR/libs/iphoneos" "$SCRIPT_DIR/libs/iphonesimulator"
cp "$TARGET_DIR/aarch64-apple-ios/release/librastnegar_ios.a" \
   "$SCRIPT_DIR/libs/iphoneos/librastnegar_ios.a"
cp "$TARGET_DIR/aarch64-apple-ios-sim/release/librastnegar_ios.a" \
   "$SCRIPT_DIR/libs/iphonesimulator/librastnegar_ios.a"

echo "==> Generating Xcode project via xcodegen"
pushd "$SCRIPT_DIR" >/dev/null
xcodegen generate --spec project.yml

echo "==> Building unsigned RastNegar.app (iphoneos Release)"
rm -rf "$SCRIPT_DIR/build"
xcodebuild \
  -project RastNegar.xcodeproj \
  -scheme RastNegar \
  -configuration Release \
  -sdk iphoneos \
  -derivedDataPath "$SCRIPT_DIR/build" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  build

APP_BUNDLE="$SCRIPT_DIR/build/Build/Products/Release-iphoneos/RastNegar.app"
if [ ! -d "$APP_BUNDLE" ]; then
  echo "Error: Expected app bundle not found at $APP_BUNDLE" >&2
  exit 1
fi

echo "==> Packaging $OUT_DIR/RastNegar-iOS.zip"
mkdir -p "$OUT_DIR"
STAGE_DIR="$SCRIPT_DIR/build/package"
rm -rf "$STAGE_DIR"
mkdir -p "$STAGE_DIR/xcode-project"
cp -R "$APP_BUNDLE" "$STAGE_DIR/RastNegar.app"
cp -R \
  "$SCRIPT_DIR/RastNegar.xcodeproj" \
  "$SCRIPT_DIR/RastNegarApp.swift" \
  "$SCRIPT_DIR/RastNegar-Bridging-Header.h" \
  "$SCRIPT_DIR/Info.plist" \
  "$SCRIPT_DIR/project.yml" \
  "$SCRIPT_DIR/Assets.xcassets" \
  "$SCRIPT_DIR/libs" \
  "$STAGE_DIR/xcode-project/"

rm -f "$OUT_DIR/RastNegar-iOS.zip"
(cd "$STAGE_DIR" && zip -qry "$OUT_DIR/RastNegar-iOS.zip" RastNegar.app xcode-project)
popd >/dev/null

echo "==> Done: $OUT_DIR/RastNegar-iOS.zip"
