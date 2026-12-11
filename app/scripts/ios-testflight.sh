#!/usr/bin/env bash
# Oppdaterer iOS-appen og laster den opp til TestFlight fra en Mac (Xcode med innlogget Apple-ID og automatisk signering).
#   bash app/scripts/ios-testflight.sh            → KI MSH (Home Assistant)
#   bash app/scripts/ios-testflight.sh homey      → KI MSH Homey
#   bash app/scripts/ios-testflight.sh --xcode    → bygg og åpne Xcode (Product → Archive → Distribute selv)
# Byggnummeret settes til tidspunktet (ÅÅÅÅMMDDTTMM), så TestFlight alltid godtar opplastingen.
# Team: KI_TEAM=ABCDE12345 bash … , ellers lest fra Apple-sertifikatet i nøkkelringen og husket i ~/.ki-msh-team.
set -euo pipefail
cd "$(dirname "$0")/../.."
APP=app; XCODE=0
for a in "$@"; do case "$a" in homey) APP=app-homey ;; --xcode) XCODE=1 ;; esac; done

# dist/ og frontend-kopien bygges på nytt under – lokale byggfiler skal ikke stoppe git pull
git checkout -- dist/ki-msh.js custom_components/ki_msh/frontend/ki-msh.js app/ios/App/App.xcodeproj/project.pbxproj 2>/dev/null || true
git pull --ff-only
npm ci && npm run build                     # dashbordet (dist/ki-msh.js)
cd "$APP"
npm ci
npm run sync                                # www/ (+ ios/ for Homey) og «npx cap sync»
# Versjon = package.json, byggnummer = tidspunkt – også i Xcode-prosjektet, så Product → Archive i Xcode gir f.eks.
# 1.13.2 (202612111620) og ikke 1.0 (n) (TestFlight viser høyeste versjon øverst, 1.0 havner under eldre bygg)
BUILD=$(date +%Y%m%d%H%M)
VER=$(node -p "require('../package.json').version")
perl -pi -e "s/MARKETING_VERSION = [^;]*;/MARKETING_VERSION = $VER;/g; s/CURRENT_PROJECT_VERSION = [^;]*;/CURRENT_PROJECT_VERSION = $BUILD;/g" ios/App/App.xcodeproj/project.pbxproj
echo "Versjon $VER ($BUILD)"
[ "$XCODE" = 1 ] && { npx cap open ios; exit 0; }

# Apple Developer-teamet (Capacitor-prosjektet har ikke noe team satt)
TEAM="${KI_TEAM:-$(cat ~/.ki-msh-team 2>/dev/null || true)}"
if [ -z "$TEAM" ]; then
  for c in "Apple Distribution" "Apple Development" "iPhone Distribution" "iPhone Developer"; do
    TEAM=$(security find-certificate -a -c "$c" -p 2>/dev/null | awk '/BEGIN/{n++} n==1' | openssl x509 -noout -subject 2>/dev/null | sed -n 's/.*OU *= *\([A-Z0-9]\{10\}\).*/\1/p')
    [ -n "$TEAM" ] && break
  done
fi
if [ -z "$TEAM" ]; then
  echo "Fant ikke Apple-teamet. Kjør med KI_TEAM=<Team ID> (developer.apple.com › Membership details), f.eks.:"
  echo "  KI_TEAM=ABCDE12345 bash app/scripts/ios-testflight.sh"
  exit 1
fi
echo "$TEAM" > ~/.ki-msh-team
echo "Apple-team: $TEAM"

OUT=build/testflight
rm -rf "$OUT"; mkdir -p "$OUT"
cat > "$OUT/ExportOptions.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>$TEAM</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
EOF
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$OUT/App.xcarchive" \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM" CODE_SIGN_STYLE=Automatic \
  MARKETING_VERSION="$VER" CURRENT_PROJECT_VERSION="$BUILD" archive
xcodebuild -exportArchive -archivePath "$OUT/App.xcarchive" -exportPath "$OUT" \
  -exportOptionsPlist "$OUT/ExportOptions.plist" -allowProvisioningUpdates
echo "Lastet opp $APP $VER ($BUILD) til TestFlight – klar om noen minutter når Apple har behandlet bygget."
