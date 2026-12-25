#!/bin/sh
# Builds the iPhone app for the App Store and sends it to App Store Connect,
# for TestFlight (docs/applications-mobiles.md, "TestFlight"):
#
#   ios/testflight.sh
#
# On a Mac with Xcode signed in to the paid Apple account, Node 24, and
# ios/App/Local.xcconfig setting that account's team (DEVELOPMENT_TEAM).
# The archive stays in Xcode's Organizer (Window > Organizer).
set -eu

cd "$(dirname "$0")/.."
local_config=ios/App/Local.xcconfig

node_major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$node_major" -lt 24 ]; then
  echo "The Capacitor CLI needs Node 24 or newer, not $(node --version)." >&2
  exit 1
fi
if ! grep -Eq '^[[:space:]]*DEVELOPMENT_TEAM[[:space:]]*=[[:space:]]*[A-Z0-9]{10}' "$local_config" 2>/dev/null; then
  echo "$local_config must set DEVELOPMENT_TEAM to the paid team's ID." >&2
  exit 1
fi
if grep -Eq 'FreeTeam\.entitlements|\.free[[:space:]]*$' "$local_config"; then
  echo "$local_config still has the free account's lines: keep only DEVELOPMENT_TEAM." >&2
  exit 1
fi
if [ -n "${CAP_SERVER_URL:-}" ]; then
  echo "CAP_SERVER_URL is set: a TestFlight build must open the real site. Unset it first." >&2
  exit 1
fi

npm ci
npx cap sync ios

archive="$HOME/Library/Developer/Xcode/Archives/$(date +%Y-%m-%d)/Tonton Toto $(date '+%Y-%m-%d %H.%M.%S').xcarchive"
xcodebuild archive \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$archive" \
  -allowProvisioningUpdates \
  -quiet

export_dir=$(mktemp -d)
xcodebuild -exportArchive \
  -archivePath "$archive" \
  -exportOptionsPlist ios/App/ExportOptions.plist \
  -exportPath "$export_dir" \
  -allowProvisioningUpdates
rm -rf "$export_dir"

echo "Sent to App Store Connect. Apple processes it in 5 to 30 minutes, then it appears in TestFlight."
