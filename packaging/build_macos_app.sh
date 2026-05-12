#!/bin/zsh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="小蓝芽"
BUNDLE_ID="com.local.petbuddy"
DIST_DIR="$ROOT_DIR/dist"
APP_BUNDLE="$DIST_DIR/$APP_NAME.app"
ZIP_PATH="$DIST_DIR/$APP_NAME-mac-arm64.zip"
SHARE_ZIP_PATH="$DIST_DIR/xiaolanya-mac-arm64.zip"
ELECTRON_APP="$ROOT_DIR/node_modules/electron/dist/Electron.app"
APP_RESOURCES="$APP_BUNDLE/Contents/Resources/app"
PLIST="$APP_BUNDLE/Contents/Info.plist"

if [ ! -d "$ELECTRON_APP" ]; then
  echo "Electron runtime not found. Run npm install first."
  exit 1
fi

mkdir -p "$DIST_DIR"
rm -rf "$APP_BUNDLE" "$ZIP_PATH" "$SHARE_ZIP_PATH"

cp -R "$ELECTRON_APP" "$APP_BUNDLE"
mkdir -p "$APP_RESOURCES"

cp "$ROOT_DIR/package.json" "$APP_RESOURCES/package.json"
cp "$ROOT_DIR/main.js" "$APP_RESOURCES/main.js"
cp "$ROOT_DIR/preload.js" "$APP_RESOURCES/preload.js"
cp -R "$ROOT_DIR/renderer" "$APP_RESOURCES/renderer"
cp -R "$ROOT_DIR/assets" "$APP_RESOURCES/assets"

/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName $APP_NAME" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleName $APP_NAME" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $BUNDLE_ID" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :LSApplicationCategoryType public.app-category.productivity" "$PLIST"
/usr/libexec/PlistBuddy -c "Delete :ElectronAsarIntegrity" "$PLIST" >/dev/null 2>&1 || true

codesign --force --deep --sign - "$APP_BUNDLE" >/dev/null
ditto -c -k --keepParent "$APP_BUNDLE" "$ZIP_PATH"
cp "$ZIP_PATH" "$SHARE_ZIP_PATH"

echo "Built app: $APP_BUNDLE"
echo "Built zip: $ZIP_PATH"
echo "Built share zip: $SHARE_ZIP_PATH"
