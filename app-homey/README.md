# Skjold Heim (iOS og Android)

Samme KI MSH-dashbord som HA-appen (`app/`) – samme kort, popups, design og «Tilpass» – men med **Homey Pro** som
datakilde i stedet for Home Assistant. Egen app (`no.kristo.kimsh.homey`, «Skjold Heim», «Heim» under ikonet), så den kan ligge ved
siden av HA-appen.

## Slik virker det
- `src/` kjøres **uendret**. `web/live-homey.js` lager det samme `hass`-objektet som Home Assistant gir kortene, bygget fra
  Homey Pro sitt lokale Web API (`http://<ip>/api/…`). Dashbordet er HA-appens runtime (`app/prototype/ki/runtime.html?homey`).
- **Onboarding** (`web/index.html`): Velkommen (Norsk/English) → Finn Homey (IP-adresse) → API-nøkkel → Klar.
  - Nøkkelen lages på my.homey.app → Innstillinger → API-nøkler, med tilgang til enheter, soner, flows, brukere, innsikt,
    logikk, geolokasjon og apper. Den lagres bare i appen og kan trekkes tilbake når som helst.
  - For å endre personstatus trenger nøkkelen også tilgang til å styre tilstedeværelse. Homey skiller mellom egen bruker (`homey.presence.self`) og andre brukere (`homey.presence`).
  - Neste oppstart går rett til dashbordet. Ugyldig nøkkel sender deg tilbake til nøkkelsteget.
- **Demo uten Homey**: samme demo med testdataene som i HA-appen.

| Dashbordet trenger (HA) | Fra Homey |
|---|---|
| Entiteter og tilstander | Enheter × capabilities: `light`, `switch`, `climate`, `cover`, `lock`, `media_player`, `vacuum`, `alarm_control_panel`, `fan`, `button`; `measure_*`/`meter_*` → `sensor.*`, `alarm_*` → `binary_sensor.*` |
| Områder og etasjer | Soner (soner rett under Hjem som har undersoner = etasjer) |
| Tjenestekall | `PUT …/device/<id>/capability/<cap>` (lysstyrke, farge, fargetemperatur, termostat, gardiner, lås, alarm, høyttaler …) |
| Scener og skript | Flows som kan startes (mappe «Scener»/«Scenes» → `scene.*`, ellers `script.*`) |
| Personer | Homey-brukere (hjemme/borte) |
| Hjelpere | Logikk-variabler → `input_boolean`/`input_number`/`input_text` |
| Historikk og statistikk | Insights (`history/history_during_period`, `recorder/statistics_during_period`) |
| Live-oppdateringer | Homeys socket.io (samme protokoll som Athoms `homey-api`), ellers henting hvert 4. sekund |
| Vær og sol | `weather.home` med prognoser fra met.no, `sun.sun` regnet ut fra Homeys posisjon |
| ki-store («Tilpass»-valg) | Lagres lokalt i appen |

| Innstillinger | **Homey-apper**: status, av/på, start på nytt, lagrede verdier og appens egen innstillingsside (se under) |

### Homey-apper
Innstillinger (tannhjulet) åpner «Homey-apper». Våre egne apper (`no.kristo.*`) ligger øverst.
- **Lagrede verdier** (`manager/apps/app/<id>/setting`) kan endres direkte: av/på, tall, tekst og JSON.
- **«Åpne innstillinger»** viser appens egen innstillingsside, den samme som i Homey-appen.
  - Siden kjører i en sandkasse-iframe (uten tilgang til dashbordet eller API-nøkkelen) med en Homey-bro i stedet for `/homey.js`: `Homey.get/set/unset`, `Homey.api` → `/api/app/<id>/…`, `Homey.__`/`data-i18n`, alert/confirm og ready.
  - Sidene til våre egne apper ligger i `web/homey-apps/<appId>/`. Oppdater dem når en app får ny innstillingsside:
    `node scripts/vendor-apps.mjs <mappe med klonene av homey-*-repoene>`
- API-nøkkelen trenger tilgangen **Apper** (i tillegg til enheter, soner, flows, brukere, innsikt, logikk og geolokasjon).

- Entitets-ID-ene lages fra navnene (`light.taklampe`, `sensor.soverom_sensor_temperature`) og huskes per Homey-ID, så
  oppsettet ditt ikke brytes når du gir nytt navn til en enhet.
- Det som bare finnes i Home Assistant (HA-innstillingene, KI-integrasjonene, Lovelace-lagring) vises ikke eller sier
  «Finnes ikke i Homey-appen». Kortene som mangler data viser «–» som ellers.

## Bygge
```bash
cd app-homey
npm ci
npm run build          # www/ (onboarding + dashbordet med src/ og live-homey.js)
npm run native         # android/ og ios/ fra app/, med appId no.kristo.kimsh.homey og navnet «Skjold Heim», «Heim» under ikonet
npx cap sync
```
- **Android**: `cd android && ./gradlew assembleDebug` (Android SDK, JDK 21).
- **iOS**: `npx cap open ios` og kjør fra Xcode.
- **GitHub Actions** (`.github/workflows/app-homey.yml`): tester først, så APK, simulator-app og usignert `.ipa`.
  Ved en release legges `ki-msh-homey.apk` og iOS-filene ved. APK-en signeres med samme nøkkel som HA-appen hvis den finnes.
- `android/` og `ios/` sjekkes ikke inn: de lages fra HA-appens native prosjekter, så rettelser der følger med.

## Test
```bash
node test/homey-check.mjs   # husmodell, tjenestekall, historikk og (med www/ bygget) appen ende til ende mot en falsk Homey
```
Testdataene ligger i `test/mock-homey.mjs`.
