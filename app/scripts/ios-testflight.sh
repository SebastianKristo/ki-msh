#!/usr/bin/env bash
# Oppdaterer iOS-appen og laster den opp til TestFlight fra en Mac (Xcode med innlogget Apple-ID og automatisk signering).
#   bash app/scripts/ios-testflight.sh            → KI MSH (Home Assistant)
#   bash app/scripts/ios-testflight.sh homey      → KI MSH Homey
#   bash app/scripts/ios-testflight.sh --xcode    → bygg og åpne Xcode (Product → Archive → Distribute selv)
# Byggnummeret settes til tidspunktet (ÅÅÅÅMMDDTTMM), så TestFlight alltid godtar opplastingen.
set -euo pipefail
cd "$(dirname "$0")/../.."
APP=app; XCODE=0
for a in "$@"; do case "$a" in homey) APP=app-homey ;; --xcode) XCODE=1 ;; esac; done

git pull --ff-only
npm ci && npm run build                     # dashbordet (dist/ki-msh.js)
cd "$APP"
npm ci
npm run sync                                # www/ (+ ios/ for Homey) og «npx cap sync»
[ "$XCODE" = 1 ] && { npx cap open ios; exit 0; }

BUILD=$(date +%Y%m%d%H%M)
VER=$(node -p "require('../package.json').version")
OUT=build/testflight
rm -rf "$OUT"; mkdir -p "$OUT"
cat > "$OUT/ExportOptions.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
EOF
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$OUT/App.xcarchive" \
  -allowProvisioningUpdates MARKETING_VERSION="$VER" CURRENT_PROJECT_VERSION="$BUILD" archive
xcodebuild -exportArchive -archivePath "$OUT/App.xcarchive" -exportPath "$OUT" \
  -exportOptionsPlist "$OUT/ExportOptions.plist" -allowProvisioningUpdates
echo "Lastet opp $APP $VER ($BUILD) til TestFlight – klar om noen minutter når Apple har behandlet bygget."
