# Endringslogg

Én seksjon per fiks-prompt (nyeste først). Detaljer står i kommentarene i `src/` («Fiks NN.x») og i `docs/avvik.md`.

## 1.13.37 · Orbit med egen navigasjon

- Orbit åpner nå et eget dashbord med rom, scener og vær. Velg Enheter for å filtrere etter type, Oversikt for ditt personlige dashbord og Mer for snarveiene dine.
- Trykk på en enhet for å styre den i et eget ark på telefonen eller ved siden av rommet på brede nettbrett. Lys med fargestyring har egen fargevelger.
- Rom, innstillinger, menyer, lys, media og popupvinduer følger Orbit i lys og mørk modus. Klassisk er fortsatt standard.

## 1.13.36 · Orbit

- Velg mellom Klassisk og Orbit i oppsettet eller under Design og tema. Klassisk er fortsatt standard og beholder fargevalgene dine.
- Orbit følger lys og mørk modus. På Hjem kan du velge rom, starte scener og styre temperatur, lys, vifter og media fra egne kort. På brede nettbrett vises kontrollene ved siden av de vanlige kortene.

## 1.13.35 · Personstatus i Homey

- Hjemme/Borte og Våken/Sover bruker nå riktig Homey-adresse. Appen sjekker statusen etter lagring og henter endringer fra Homey når appen blir aktiv igjen. Ved manglende tilgang vises en feilmelding.

## 1.13.34 · Kameravisning i appens tema

- Kamera følger appens lyse og mørke tema. Hver handling har sin egen avrundede knapp, og hendelsene vises i egne rader med miniatyrbilde og avspilling. Valgt kamera og visningsmodus har samme rosa–fersken-gradient.

## 1.13.33 · Kamera åpnes direkte i fullskjerm

- I Skjold Heim åpner Kamera-flisa og «Mer» fullskjerm på iPhone og iPad. Krysset går tilbake til dashbordet. Pilknappen i bildet viser den vanlige kamera-popupen med innstillinger.

## 1.13.32 · Kamera i fullskjerm og navn fra UniFi Protect

- Kameravisningen har flytende kontroller og viser hendelsene ved siden av bildet på iPad og under bildet på stående iPhone.
- Med Hustillegg 1.7.2 vises navn som UniFi Protect sender med hendelsen. Ansikter uten navn vises som «Ukjent ansikt». Vanlig persondeteksjon vises fortsatt som «Person».

## 1.13.31 · Klipp og miniatyrbilder fra UniFi Protect, Norgespris rettet

- **UniFi Protect (Homey):** kamera i fullskjerm viser hendelsene rett fra Protect – type (person, bil, dyr, pakke, ringeklokke, bevegelse), varighet, treffprosent og miniatyrbilde. Trykk på en hendelse spiller klippet; «Direkte» går tilbake til kameraet. Krever Homey-tillegg 1.7.0 og en lokal Protect-bruker lagt inn i innstillingene der (passordet blir på Homey). Virker også borte fra hjemmet (Fiks 70.69).
- **Norgespris i Strømregning (Homey):** måneden viste «Norgespris har kostet deg … mer» selv om den sparte deg penger. KI Energi sin strømkostnad er allerede med Norgespris, og kompensasjonen ble lest med feil fortegn og lagt oppå. Nå vises Strøm som spotkostnaden og Norgespris som fratrekk, og summen stemmer (Fiks 70.70).

## 1.13.30 · Ny dørlås, kamera i fullskjerm og status-LED

- **Dørlås:** låsen er nå en stor loddrett skyvebryter – knotten nede = låst, oppe = ulåst. Dra opp for å låse opp (eller hold/trykk etter valget i Tilpass), dra ned eller trykk for å låse. Samme bryter vises når du åpner selve låse-entiteten (Fiks 70.67).
- **Kamera i fullskjerm:** fullskjerm-knappen åpner en visning over hele skjermen med ett kamera (sveip eller velg kamera) eller rutenett (2 kolonner, 3 kolonner, liste), knapper for bilde, privat, LED, lys, sirene og snakk, og hendelsene siste døgn for kameraet (Fiks 70.68).
- **Status-LED (Homey · UniFi Protect):** hvert kamera får en LED-bryter som bruker appens handlingskort «Set camera status LED». UniFi-appen kan ikke lese tilstanden, så bryteren viser det du sist valgte.
- **Hendelser (Homey · UniFi Protect):** siste bevegelse, smartdeteksjon (med treffprosent) og ringing vises i hendelseslisten, sammen med bevegelseshistorikken fra Homey Insights. Klipp og miniatyrbilder av hendelser finnes ikke i UniFi-appen på Homey.

## 1.13.29 · Skjold Heim

- **Nytt navn:** Homey-appen heter «Skjold Heim», og under ikonet står «Heim».
- **Strøm → nettleietrinnet i toppkortet:** trinnet og «kW til neste» hentes fra nettselskapets egne tall (KI Energi / Strømkalkulator) når de finnes, i stedet for et anslag fra timestatistikk som kunne vise høyeste trinn og «0,0 kW til neste».
- **Støvsuger:** romnavnene får stor forbokstav.
- **«Mer»-menyen i Homey-appen:** Ruter, Kart, Gjøremål, Vær og Kalender er tatt bort (Vær og Kalender nås fra oppsummeringen på Hjem).
- **Søppel på Homey:** finnes ingen tømmedager, viser søppelkortet «Legg inn tømmedager». Der legger du inn avfallstype, en hentedag og hvor ofte (hver uke, annenhver …). Det lagres i Homey-tillegg, som regner ut neste henting selv (Fiks 70.66).

## 1.13.28 · Strømregning, Norgespris og Klima-moduser på Homey

- **Norgespris på Homey:** «Spart med Norgespris» for i dag, uke, måned og år, og «Hva du hadde betalt» med spotpris og med Norgespris, hentes fra Homey-tillegg (huset per døgn/måned/år). Denne timen fra KI Energi.
- **Strømregning på Homey:** Dag, Uke og År og kalenderen fylles fra døgnene Homey-tillegg har ført. Fordelingen på strøm, nettleie og avgifter per døgn følger månedens andeler fra KI Energi (et anslag – summen per døgn er den førte).
- **Klima-moduser:** Alle borte, Hjemkomst og Ferie vises ved siden av Borte (KI Energi-appen på Homey har ikke sommermodus).
- **Klima → Diagnose:** «Timesmåler i bruk» og «Lagring av læring» viser appens egen måling og lagring i stedet for gul advarsel.
- **Statuslinjen (iOS):** feltet bak klokken følger dimmingen når en person-popup eller et annet sentrert kort åpnes – ikke lenger en lysere stripe med skarp kant, og fargen følger inn- og uttoningen.
- **Hjem-fanene:** appen åpner alltid på Hjem-fanen – også når den har ligget i bakgrunnen i mer enn 30 sekunder – i stedet for sist valgte etasje.

## 1.13.27 · Vannmåleren i toppkortet
- **Homey · Vann og sprinkler (Fiks 70.63):** m³-linjen i toppkortet kommer nå fra måleren Homey-tillegg fant (`sensor.hjemme_vannmaler`), så den vises også når appen (f.eks. Quandify Water Grip) melder vannstanden under et eget kapabilitetsnavn.

## 1.13.26 · Klima på Homey
- **Homey · Klima (Fiks 70.62):** Klima-popupen får det den manglet fra KI Energi-appen. Innstillingene (grenser, tider, varmtvann, håndklevarmer …) ble skjult fordi kortet lette etter `number.*`/`time.*`/`switch.*` mens Homey-appen lager `input_*` – nå brukes den som finnes, så rader og døgnbånd vises. Sonene får entitetene sine (termostat, effektmåler, temperaturføler fra `/motorinnstillinger`), så «W nå», «rom», «settpunkt» og grafene virker. Nytt fra `/motor`, `/hus` og `/status`: uregulert/styrt effekt (W, historikk fra Energimotor-enheten), forventet effekt (15 min–2 t fra sonenes plan), «Siste 12 timer» (kWh per time fra strømmålerens Insights), «KI sparer»/«Månedens tall» fra motorens sparerapport (tomme tellere vises ikke), neste nettleietrinn, prognoselæring og tilstedeværelse (Bortemodus). Håndklevarmerens sparing regnes mot å stå på hele døgnet med dagens totalpris – også med Norgespris. Gardiner vises ikke når appen ikke styrer dem.

## 1.13.25 · Fjerntilgang hvor som helst, vann og sprinkler
- **Homey · Vann og sprinkler (Fiks 70.61):** Vanning-popupen heter nå «Vann og sprinkler» og finnes også når huset bare har vannmåler (f.eks. Quandify Water Grip, `io.olae.quandify`) – da vises bare Forbruk og Historikk. Forbruk-fanen viser hvor vannet gikk (dusj, toalett, håndvask, kjøkken, vaskemaskin, oppvaskmaskin, ute, udefinert), hendelsene, kroner, «forklart av sensorene» og kalenderen. Tallene kommer fra den nye, selvlærende vannmodellen i Homey-tillegg 1.6.0 (`GET /vann`) som `sensor.hjemme_*_i_dag` (KI Vann-kontrakten); døgnstatistikken hentes fra tilleggets arkiv. Dagsmålet følger Homey-tillegg når kortet ikke har sitt eget. Diagnostikk: `tillegg.vann`.
- **Homey · fjerntilgang hvor som helst:** adressen velges ikke lenger bare ved oppstart. Går du hjemmefra med appen åpen, byttes det til skyen (`https://<homeyId>.connect.athom.com`) ved første nettverksfeil – handlingen (f.eks. armering av alarmen) gjentas der – og også når sanntidskoblingen faller, appen kommer fram igjen eller nettet bytter (wifi ↔ mobil). Hjemme igjen → tilbake til den lokale adressen. Sanntidskoblingen og bilde-URL-ene følger med.

## 1.13.24 · Ajax Security som alarm
- **Homey · Alarm (Ajax):** Ajax Security-appen (`com.ajax.security`) støttes – huben blir alarmpanelet (Av / Borte / Natt), tilstanden leses fra `homealarm_state` eller appens sikkerhetsmodus, og armering/deaktivering går via hubens egne flowkort («Arm in away mode», «Arm in night mode», «Disarm the alarm», «Disarm night mode» – ikke force/gruppe). Sikkerhet-kortet velger Ajax-huben etter Hjemmealarm-appen. Diagnosen viser Ajax-huben.

## 1.13.23 · Apple TV i Media, albumbilde og sprett i oppstarten
- **Homey · Media (Apple TV):** enheter fra Apple-appen (`com.basmilius.apple`) blir alltid mediaspillere – også uten `speaker_playing`/`onoff` – og `settopbox`/`tv` med volum/fjernkontroll faller ikke lenger bort. Apple TV står først i TV-fanen. Diagnosen viser mediaenhetene (app, klasse, entitet).
- **Homey · Media (albumbilde):** omslaget hentes fra enhetens Homey-bilde også når det bare har `imageId` (Squeezebox/LMS m.fl.), og URL-en får låten som versjon så bildet byttes når låten bytter.
- **App · oppstart:** oppstartsskjermen har fått litt sprett – merket hopper, rutene i huset spretter etter hverandre, taket dumper ned, og spinner/tekst glir inn (bare transform/opacity, av ved «redusert bevegelse»).

## 1.13.22 · Roborock-info og prosa uten søppel
- **Homey · Støvsuger (Roborock):** Info-fanen fylles fra Roborock-appen – totalt vasket areal, total tid og antall, og vedlikehold (hovedbørste, sidebørste, filter, sensorer). Appens capabilities får HA-Roborock-navnene (`sensor.<robot>_total_cleaning_area` …, `_<del>_time_left`), «brukt»-tid blir «igjen», og «%» regnes om med delens levetid. Diagnosen viser støvsugerens capabilities.
- **Hjem · prosa:** søppeltømmingen er fjernet fra de automatiske setningene (kan fortsatt legges til i editoren).

## 1.13.21 · Historikk fra Homey Insights og raskere Kalender-pille
- **Homey · historikk fra Insights virker:** appen spurte Homey om historikk på feil adresse (`/log/<logg-id>/entry`); Homey vil ha `/log/<enhet>/<logg-id>/entry` (eldre Homeyer: `/log/<enhet>/<capability>/entry`). Formen som virker huskes. Strøm-grafen og Norgespris-siden får timeforbruk, og grafer og historikk ellers i appen (Tesla daglig kjøring, rom) får data. Diagnosen viser formen (`insights_form`).
- **Kalender-pillen kommer raskere:** Homey-tillegg hentes straks appen starter (før etter 3,5 s), kalenderen samtidig med oppholdene og først fra Homeyen som hadde den sist. Får ikke hele svaret plass i mellomlageret, lagres det uten lange felt (`tillegg_mellomlager` i diagnosen).

## 1.13.20 · Kalender straks, Kalender = Sonarr/Radarr og hytta, Vær-statuslinje og Tesla daglig kjøring
- **Kalender-pillen er der med en gang:** Homey-appen husker siste svar fra Homey-tillegg (kalendere, Sonarr/Radarr, hyttebesøk) per Homey på enheten. Pillen og Kalender-popupen vises da straks appen starter, og oppdateres når Homey svarer. Mellomlageret er gyldig i ett døgn.
- **Kalender på Homey = Sonarr/Radarr og hyttebesøk:** Kalender-popupen viser bare fanene Hytta og Framover. Kalender, Bursdager og Posten er skjult til de slås på i Tilpass → Faner.
- **Vær i fullskjerm på iPhone:** statuslinja får himmelens øverste farge mens fullskjerm-Vær er åpen. Før ble den en mørk stripe over værbildet.
- **Tesla · daglig kjøring:** virker nå også når bilen ligger på en annen Homey (Insights hentes derfra). Mangler historikken, teller den fra første kilometerstand appen så i dag.
- Oppsummeringen krasjer ikke når det finnes kalendere uten Sonarr/Radarr.

## 1.13.19 · Strømpiller til riktig fane, Tesla ladestrøm og timeforbruk fra Homey
- **Hjem · strømpillene åpner riktig fane:** prispillen («1,58 kr») åpner Strøm → Priser og wattpillen («3180 W») Strøm → Forbruk. Strøm-popupen kan åpnes rett på en fane med `#strom-priser`, `#strom-forbruk` og `#strom-kurser`.
- **Vær i fullskjerm i modellen:** fullskjerm-Vær går opp under statuslinja i telefonrammen, som i iOS-appen. Headeren holdes under statuslinja (`--ki-sat`).
- **Tesla · ladegrense og ladestrøm fra Homey:** ladegrensen (50–100 %) og en ny ladestrøm-rad (− / + i ampere) i Lading-fanen settes via Tesla-appens handlingskort («Set charge limit SoC» / «Set charge current»), også når bilen ligger på en annen Homey. Før ga ladegrensen «Ladegrensen endres i Tesla-appen». I HA brukes `number.*_charge_current`.
- **Homey · Strøm-grafene får timeforbruk:** finnes ikke strømmålerens energilogg under den vanlige ID-en, slås den opp i Homeys loggliste. Mangler den helt, regnes kWh per time fra målerens effektlogg (W). Diagnosen viser hva som ble hentet (`energi`).

## 1.13.18 · Kalender i oppsummeringen og søppel fra Min Renovasjon

- **Fiks 70.49 · Søppel fra Min Renovasjon (Homey):** Tømmekalender-enheten i Norkart-appen (`no.norkart.renovasjon`) gir en dato per avfallstype. Den blir `sensor.avfall_<type>` med `days_to_pickup`/`raw_date` (Søppel-kortet og -popupen) og `sensor.neste_tomming` (Hjem og oppsummeringen). Går foran Homey-tilleggets egne intervaller.
- **Fiks 70.48 · Kalender i oppsummeringen:** «Vi har … hendelser i dag» teller nå også Sonarr-episoder og Radarr-filmer som kommer i dag (f.eks. fra Homey-tillegg), og vises selv uten `calendar.*`. Kalendere som dukker opp etter oppstart (Homey) hentes straks i stedet for å vise «– hendelser» i 15 min.

## 1.13.17 · Tesla-lås, Vær og Kalender i «Mer», Homey-tillegg prøver igjen

- **Fiks 70.47 · Tesla-lås viste motsatt tilstand (Homey):** Tesla-appen setter `car_doors_locked` = ikke låst (true = ulåst). Låseknappen og tilstanden i Tesla-popupen følger nå det, begge veier.
- **Fiks 70.47 · Vær og Kalender i «Mer»:** når popupene finnes, ligger de i navbarens «Mer» – før nådde man Kalender bare via pillen «hendelser i dag».
- **Fiks 70.47 · Homey-tillegg prøver igjen etter 2 min:** svarer Homey-tillegg 404 (f.eks. mens appen starter på nytt etter en oppdatering), prøver KI MSH igjen etter 2 min og når appen kommer fram igjen – ikke først etter 30 min. Gjelder opphold, kalender, status og enhetsforbruk. Diagnosen viser `forbruk`.

## 1.13.16 · Vær- og Kalender-popup, stedsprikk og enhetsforbruk på Homey

- **Fiks 70.46 · Strøm-popupen på Homey fra Homey-tillegg 1.5.0 (enhetsforbruk):** live-homey henter `GET /forbruk` hvert minutt og lager de samme sensorene som ki_enhetsforbruk i HA (`sensor.<enhet>_energy_daily|_monthly|_yearly`, `sensor.um_daily_cost_<enhet>`/`um_monthly_cost_<enhet>` + `_norgespris`), husets måned/år (søsken til «Forbruk i dag») og Kurser-treet (`sensor.ki_enhetsforbruk_kurser`: Kategorier + Kurser, ellers Rom). Strøm → Kurser bruker treet når kortet ikke har egne kurser. `energy/get_prefs` svarer med hovedmåleren som strømnett og enhetene med måler som enhetsforbruk, så grafen og Energi-popupen virker.
- **Fiks 70.45 · Stedsprikk på alle i headeren:** hilsen-headeren viste merke bare for borte/sone/sover – den som var hjemme fikk ingen prikk. Nå får hjemme et grønt hus, og ukjent sted en grå kartnål. Diagnosen viser personene (Homey hjemme/borte og hvilken HA-person de er koblet til).
- **Fiks 70.44 · Vær- og Kalender-popupen på Homey:** dashbordet ble bygd én gang ved oppstart, før været fra yr.no og Homey-tillegg (hytta, Sonarr/Radarr, iCal) hadde svart – så popupene ble aldri laget. Runtime genererer nå strategien på nytt når nye domener/plattformer dukker opp og legger til popupene som mangler (uten ombygging). Feiler Sonarr/Radarr, vises feilen i diagnosen (`kalender_feil`).

## 1.13.15 · Vær på Homey 13

- **Fiks 70.43 · Vær på Homey 13:** Homey 13 svarer 404 på `manager/geolocation/`, så appen fikk ingen posisjon og hentet aldri været fra yr.no (heller ikke sol opp/ned). Posisjonen hentes nå fra `manager/geolocation/option/location` (den gamle adressen som reserve), huskes per Homey, og `zone.home` fra HA-posisjon brukes hvis Homey ikke har noen. Diagnosen viser `vær: { posisjon, hentet }` og iCal-kalenderne fra Homey-tillegg.

## 1.13.14 · Kalendere og elbil mot diesel på Homey

- **Homey · Fiks 70.40:** prosa-kortet på engelsk – to setninger ble én tekstbit («på. Det blir»), så den ble stående på norsk. Teksten før/etter hver pille ligger nå i egne `<span>`.
- **Homey · Fiks 70.41:** iCal-kalendere fra Homey-tillegg 1.4.0 (iCloud, Google, Outlook …) → `calendar.<navn>` med farge, og hendelsene via `callApi('GET', 'calendars/…')`, så Kalender → Kalender viser dem. Lenkene blir på Homey.
- **Homey · Fiks 70.42:** Tesla → Sparing: nytt kort «Elbil mot <dieselbil>» fra Homey-tillegg 1.4.0 (Audi A6 2011 2.0/3.0 TDI eller egen bil) – rekkevidde, full tank mot full lading hjemme og på hurtiglader, kostnad per mil og hvor du ladet. Dieselprisen er SSBs månedssnitt (eller egen). «Diesel ville kostet / Strøm kostet» og «% billigere» vises nå også på Homey.

## 1.13.13 · Prosa med nedbør, søppel og støvsuger

- **Homey · Fiks 70.39:**
  - Prosa-kortet: nye setninger for nedbør de neste 12 timene («Det blir regn fra kl. 15»), søppeltømming med avfallstype («Søppelet hentes i morgen: …») og støvsugeren når den gjør rent. Gjelder også lagret prosa (slå av med `prose_ekstra: false`).
  - Søppeltømming: avfallstyper med komma i navnet («Mat-, plast- og restavfall») vises riktig.
  - Støvsugerrom: prøver igjen til enhetene er lastet, godtar kort på enheten, titler på flere språk, nedtrekkslister og rom-capabilities.

## 1.13.12 · Homey-tillegg, romscener, KI Energi, Zaptec og ladepris

- **Homey · Fiks 70.37:**
  - Innstillinger-toppkortet henter Nattmodus og Privatmodus fra Homey-tillegg (`switch.nattmodus`, `switch.privatmodus`); lagrede HA-entiteter som ikke finnes, faller tilbake til auto.
  - Kamera-flisa åpner Kamera-popupen. Prosa-kortet bruker været fra yr.no når den lagrede værentiteten ikke finnes.
  - Ark (f.eks. «Strøm i dag») låser scrollen på siden bak.
  - More-info → Detaljer viser app og enhetstype i stedet for entitets-ID, integrasjon og «Kopier entitets-ID». Høyttalere viser bare sine egne sensorer.
  - Termostathjulet og andre «tic»-haptikker virker på iPhone (lett impact i stedet for `selectionChanged`).
  - Utelys: neste tenning/slukking fra KI Utelys-appens prognose.
  - Støvsuger: rommene fra Roborock-appens «rengjør rom»-kort; rom-rengjøring kjører kortet.
  - Romscener: Homey-stemninger (Moods) blir scenefliser i rommet. Homey-tillegg kan lage «Maks lys», «Komfort», «Middag» og «TV-kveld» per rom.
  - Klima: kWh igjen, uregulert, varmtvann reservert og målekilde fra KI Energi. Bereder: oppvarmingsvindu, billige timer, neste frist og alle innstillinger. Håndklevarmeren fra KI Energi.
  - Strømpris-grafen får 24 timer på riktig plass (tidligere timer i dag huskes).
  - Søppeltømming fra Homey-tillegg (`sensor.neste_tomming`).
  - «Bytt sted» kan bytte automatisk til Homeyen der du er hjemme (standard på, av/på i menyen; manuelt bytte respekteres i 2 t).
  - Tesla-låsen bruker Homeys `locked` når den finnes.
- **Homey · Fiks 70.38:**
  - Zaptec-laderen (com.zaptec: Go, Go 2, Home, Pro) og andre elbilladere: start/stopp, ladeeffekt, status, bil tilkoblet, energi per økt og i år, strømgrense, lademodus og kabellås (`zaptec_<navn>_*`). Tesla-popupen bruker laderen.
  - Ladepris fra Homey-tillegg (Lading): «Pris» (estimat for neste lading på de billigste timene), «Sist lading» og Sparing-fanen (spart denne måneden/i år, kostnad per mil elbil/diesel, ladepris, diesel ikke fylt, CO₂) regnes ut av laderen eller Teslaen × totalprisen fra KI Energi.

## 1.13.11 · Alarm og Kamera på Homey

- **Alarm og Kamera på Homey (Fiks 70.36):** Alarm-flisa og teksten på Hjem tok det første alarmpanelet – hos en med UniFi Protect var det et utilgjengelig «Alarm», så flisa var tom og pekte aldri til Hjemmealarm. Nå velges Hjemmealarm-appen først, så et panel som svarer (`M.autoAlarm`), også når en lagret alarm ikke finnes her. Sikkerhet og Kamera ligger i «Mer» når popupene finnes, og en lagret kameraliste der ingen av kameraene finnes (f.eks. fra Home Assistant) gir autokonfig i stedet for «Fant ingen kameraer».

## 1.13.10 · Feilsøking og Homey-tillegg (Hytta og Framover) i Homey-appen

- **Kalender på Homey: Hytta og Framover fra Homey-tillegg:** den nye Homey-appen «Homey-tillegg» (tidligere Nattmodus, `no.kristo.nattmodus` 1.1.0) logger hvem som sover hvor, natt for natt, og henter Sonarr/Radarr-kalenderen på hjemmenettet. KI MSH-appen henter oppholdene fra alle lagrede Homeyer (hjemme, hytta …) → Kalender → Hytta, og kalenderen → Framover. Hvert 10. minutt; Homeyer uten appen spørres igjen etter 30 min. Status står i Feilsøking.
- **Feilsøking i Homey-appen:** Innstillinger → Homey → Feilsøking viser hvilket bygg som kjører (versjon, commit, tidspunkt), Homey-tilkoblingen, Hjemmealarm (appen funnet, status hentet, feilmeldingen), kamera (UniFi Protect, kamera-enheter fra Homey, kameraer i appen), apptilgang og de siste feilene (API-kall som feilet, JS-feil). «Kopier rapport» gir JSON uten nøkler, klar til å lime inn i en feilmelding.

## 1.13.9 · Renere velkomst, Tesla på alle Homeyer, ekte Vær og KI Energi-varsler i Homey-appen

- **Ringeklokke fra UniFi Protect på Homey:** ringet (appens last_ring_at) gir binary_sensor.<kamera>_doorbell i 30 s, så ringebanneret («Det ringer på · Inngang») og #ringeklokke virker i Homey-appen.
- **Homey-appen uten Ruter og Kart:** popupene lages ikke på Homey (heller ikke når navbaren peker dit).
- **Oppstart uten fontbytte (Homey-appen):** Space Grotesk ligger nå i appen og lastes før oppstartsbildet (logoen og «Et prosjekt fra Skjold Lab») tegnes. Før kom fonten fra Google Fonts etter bundelen, så teksten byttet font midt i oppstarten.
- **Velkomstsiden (Homey-appen):** renere – lite hode, alle Homeyene i én liste som ruller, «Legg til en Homey» og de andre valgene samlet nederst. Ingen språkvelger: appen følger telefonens språk for appen (iOS: Innstillinger → KI MSH Homey → Språk).
- **Tesla på alle Homeyer:** bilen kjennes igjen også via Homey Link, og har Homeyen ingen Tesla, hentes den fra en annen lagret Homey (Oslo først). Knappene styrer bilen på den Homeyen.
- **Støvsuger på Homey:** lagrede Home Assistant-ID-er som ikke finnes ignoreres, så roboten fra Homey brukes. Rom-oppsettet bruker ikke HA-ord.
- **Vær i Homey-appen:** #vaer er nå den ekte vær-popupen med data fra met.no (Yr), ikke Nordlys-designet med eksempeldata.
- **KI Energi-varsler på Homey:** appens egne varslingsvalg (Hjemkomst, Helgespørsmål, Ferie) vises som brytere i Innstillinger → Strøm og lagres i KI Energi-appen (husinnstillinger.varsler).

## 1.13.8 · Nattmodus-appen, onboarding og Strømregning på Homey, uten varslingsskuff
- **Homey · Nattmodus-appen (ny, `homey-apps/nattmodus`, `no.kristo.nattmodus`):** nattmodus for hele huset – på ved klokkeslett eller når alle som er hjemme sover, av ved vekketid (hverdag/helg), når noen våkner eller når alle har dratt; slukker lyset (hele huset eller valgte soner, unntatt valgte lys), pauser musikk/TV og kan sette Hjemmealarm. Flowkort for på/av, betingelse og vekketid. I KI MSH: Innstillinger-toppkortet («God natt», «Vekking kl. …») bruker appens Nattmodus-enhet, og den nye System-delen viser Nattmodus-status og Homey-systemet (CPU, minne, lagringsplass, oppetid, enheter offline) med snarvei til appens innstillinger.
- **Homey · Strømregning fra KI Energi:** Måned-visningen i Strømregning fylles fra KI Energi-appens `/status` (strøm, nettleie, avgifter, strømstøtte, Norgespris, estimat, i dag, forbruk dag/natt) og nettleie-toppene (snitt, topp 1–3, margin, trinn). Dag/uke/år har ikke historikk i appen ennå.
- **Homey-appen · onboarding ved første oppstart:** Velkommen (språk) → Homeyer (hent fra Homey-kontoen eller legg til flere) → Posisjon fra Home Assistant (valgfritt) → Klar (Tilpass alt eller rett til dashbordet). Vises én gang per enhet, kan hoppes over.
- **Homey · Tesla daglig kjøring:** Kjøring-fanen viser km i dag og de siste 7 dagene, regnet ut fra kilometerstanden i Homey Insights (Tesla-appen har ingen egen sensor). Insights virker nå for alle Tesla-sensorene.
- **Homey · Tilpass Tesla uten Home Assistant:** Entiteter-fanen, entitetsfeltene på hurtigknappene, «Lås: på betyr åpen» og prefikset er borte – Tesla-appens enheter brukes automatisk.
- **Homey · Alarm:** Hjemmealarm-appen (`no.kristo.alarm`) spørres direkte, også når Homey ikke lister appene eller appen ikke har egne enheter (prøver igjen hvert 5. minutt).
- **Homey · Kameraer:** bildet leses også når Homey bare oppgir `imageId`, og UniFi-kameraer/enheter med klassen kamera vises også uten bilde.
- **Homey · Enhetsdata (feilsøking):** Innstillinger → Homey → Enhetsdata viser app, klasse, capabilities og bilder per enhet, og kan dele/kopiere alt som JSON.
- **Varslingsskuffen er fjernet:** nedtrekkspanelet fra toppen (hurtigpanelet med varsler og fliser) finnes ikke lenger på Hjem (mobil) eller Stue (nettbrett), heller ikke «Dra ned fra toppen»-hintet eller innstillingene for det.

## 1.13.7 · Tesla, Apple TV og UniFi Protect på Homey, Homey-appen uten Home Assistant
- **Homey-appen uten Home Assistant – bortsett fra posisjon:** Home Assistant-menyene (Mer/Tilpass, Innstillinger, Tilpass-senteret, kiosk-modus og kiosk-steget i «Tilpass alt») er borte i Homey-appen. Nytt: Innstillinger → Homey → **Posisjon** kobler til Home Assistant (adresse + langtidstoken, lagres bare på enheten) og leser bare `person.*` og `zone.*`. Homey avgjør hjemme/borte; er du borte, viser avataren sonen fra Home Assistant (Jobb, Hytta …) med posisjon. Personene kobles automatisk på navn/fornavn, eller velges per Homey-bruker («Ingen» = bare Homey).
- **Homey · kameraer fra UniFi Protect (`com.ubnt.unifiprotect`):** alle Homey-enheter med kamerabilde blir kameraer i Kamera-popupen (stillbildet hentes på nytt bare mens popupen er åpen), med Opptak/Frakoblet-merke. Frigate-fanen vises ikke på Homey.
- **Homey · Privatmodus på kameraene:** Privatmodus (Innstillinger) setter alle innendørs UniFi-kameraer i personvern – opptak av (opptaksmodus «aldri» via appens flowkort) og svart bilde med «Privat»-merke; av gir forrige opptaksmodus og bildet tilbake. Hvert kamera har også egen personvern-bryter i Kamera-popupen. Utendørs kameraer (hage, inngang, carport …) berøres ikke.
- **Navbar · flere knapper:** velg 3–8 knapper i navbaren i Tilpass → Navbar (standard 6); resten ligger under Mer.
- **Homey · Tesla-logoen i navbaren** (innebygd, virker uten nett).
- **Homey · trykk på navnet åpner Bytt sted** også med én Homey (Homeyene + Innstillinger).
- **Enhetsvinduet har samme rundhet som popupene** (42 px), og **coverbildet vises** (samme bilde/stasjonslogo som Media-popupen; feiler bildet, vises logo eller ikon i stedet for et ødelagt bilde). Albumbilder fra Homey får full adresse.
- **Hjem · bilen er ikke husets lås:** Tesla-dørene er en bryter i Tesla-popupen, ikke en lås i Hjem/Dørlås.
- **Homey · Tesla-appen (`com.tesla.car`):** Tesla-popupen bruker Tesla-appens enheter (bil, batteri/lading, klima): batteri, rekkevidde, ladeeffekt/-status, ladeport, lading av/på, ladegrense, tid til full, lås, Sentry, frunk/bagasjerom, defrost, vinduer, klima (forvarming + måltemperatur), gir, fart og kilometerstand. Bilen vises ikke lenger som et tomt rom.
- **Homey · Apple TV (`com.basmilius.apple`):** Apple TV er standard-TV i Media (først i TV-fanen) med Apple-fjernkontrollen (pilene, OK, Tilbake, Hjem, spill/pause → appens fjernkontroll-knapper), nå-spilles-app og albumbilde; HomePod havner under Musikk.
- **Homey · Vanning bare fra OpenSprinkler:** «vann» i navnet (f.eks. «S02 Vannkoker») gjør ikke lenger en bryter til vanningssone; finnes OpenSprinkler-appen, brukes bare den.
- **Homey · Hjemme/Borte og Våken/Sover fra Homey-brukeren:** person-arket styrer Homeys egen tilstedeværelse og søvn for brukeren (ingen «Velg bryter i Tilpass header»).
- **Homey · Klima-innstillingene fra KI Energi:** timegrenser, reserver, dag/natt, prediktiv forvarming, maks senkede soner, bortemodus-temperaturer og VVB-innstillinger leses og lagres i KI Energi-appen (`/motorinnstillinger`, `/husinnstillinger`, `/bortemodus`); rader og blokker uten data skjules på Homey i stedet for å vise «mangler».
- **Mini-spilleren skjules når en popup er åpen** (standard – kan slås på igjen i Tilpass navbar).
- **Tilpass · toppen kuttes ikke ved scroll:** tilbake-knappen og tittelen ligger under håndtaket, ikke under det.
- **Hurtigpanelet (varsler) er jevnere:** panelet tegnes allerede ved berøring (ikke midt i første dra-frame), høyden måles én gang per trekk, slippet tegner ikke panelet på nytt, åpning/lukking følger Apple-fjæra, og uskarpheten bak glir inn i stedet for å smelle på etter animasjonen.
- **Homey · bare Homey i menyene:** «Bytt sted» viser bare Homeyene (og Innstillinger) – «Fra Homey-kontoen» og «Legg til Homey» ligger i Innstillinger → Homeyer. Home Assistant-rutenettet (Automasjoner, Scener, Backup …) vises ikke i Innstillinger-popupen i Homey-appen.
- **Hjem · Gjøremål bare når det finnes lister:** gjøremålsblokken og Gjøremål-flisen vises ikke uten `todo.*` (Homey har ingen).
- **Media åpner fanen med spillere:** er startfanen tom (f.eks. ingen TV, bare høyttalere fra Squeezebox- og Skjold-appene), åpnes fanen som har spillere.
- **Homey · Roborock:** enheter fra Roborock-appen (`be.functor.roborock`) blir støvsugere, og status leses også fra appens egen statuscapability.
- **Homey · Alarm = Hjemmealarm-appen (Ring Keypad):** Sikkerhet/Alarm leser Hjemmealarm-appens eget API (`/api/app/no.kristo.alarm/status`) – modus, utgangs-/inngangsforsinkelse («Aktiveres»), alarm, åpne og frakoblede sensorer og tastaturene. Har du lagt til Alarmpanel-enheten, berikes den; ellers lages `alarm_control_panel.hjemmealarm` rett fra appen. Av/Hjemme/Borte går til appens `/mode`, med samme sjekker som tastaturet. En valgt alarm som ikke finnes (gammel HA-ID) gir ikke lenger «Utilgjengelig · endret for 20 799 dager siden» – kortet faller tilbake til Hjemmealarm.
- **Homey · Klima-innstillingene stemmer:** motorens hovedbryter og skyggemodus kommer fra KI Energi-appens `/motor` (`aktiv`, `skygge`) og kan slås av/på (`/motorinnstillinger`). Da står det ikke lenger «Energimotoren er slått av» eller «Hvem styrer ovnene: Av» når motoren går. Sonene fra motorens plan fyller Soner-fanen. «Beredskap» (bare i HA-integrasjonen) vises ikke når den mangler, og modusen (hjemme/borte) kommer fra `/hus`. Overstyring av én sone (og «Fjern alle overstyringer») går til appens `/overstyr` og `/fjernoverstyring`.
- **Klima på engelsk:** setningen under statusen («Du har … kW å gå på» osv.) oversettes.
- **iOS · statuslinjen skifter ikke farge når du scroller:** fargen bak statuslinjen tas bare fra lag som ligger fast øverst (ark, popups, hurtigpanel) – ikke fra innhold som scroller forbi (en hvit pille i hilsenteksten gjorde den hvit).
- **Homey-steder:** traktor, by og fyrtårn som ikoner – hurtigvalg i «Tilpass <Homey>» og i oppsettet.
- **Homey · KI Energi rett fra appen:** Klima, Hjem-prosaen og Strøm leser KI Energi-appens eget API (`/motor`, `/status`, `/priser`) – også når Energimotor-/Strømkalkulator-enhetene ikke er lagt til (da fant dashbordet ingenting og sa «Fant ikke KI Energi på denne Homeyen»). Gir timebudsjett/status, husets effekt (`sensor.hele_huset_effekt`), strømpris med timepriser (`sensor.ki_energi_strompris`, velges foran andre prissensorer) og kostnad/forbruk i dag og denne måneden. Svarer ikke appen, sier Klima det.
- **Popup-header med pille (rom):** ikon-sirkelen har like mye luft til venstre som over og under (4 px).
- **Hilsen:** navnet litt mindre (ned mot 33 px) så personbildene kan være større (opptil 48 px) når alt ikke får plass.

## 1.13.6 · Statusfliser, flere Homeyer, KI Energi og VVB på Homey, større hilsen
- **Hilsen · alltid alle personene:** de (maks) 3 personbildene vises alltid – aldri færre bilder med «+N» for å få plass (+N bare for personer utover 3). Får ikke alt plass, krymper og overlapper bildene først (ned til 40 px ved full tekst), så går teksten ned mot 36 px så bildene kan være større; til slutt minste bilder (28 px).
- **Homey-appen · større hilsen:** det gamle header-oppsettet (Stor hilsen + fast 26–30 px på telefon) i appens eget lager (`ki-homey-userdata`) gjøres om til Hilsen med 44 px én gang – 70.12 gjorde det bare i HA-demoen.
- **Homey · varmtvannsbereder fra KI Energi:** Klima → Vann og bad og «Varmtvann» fylles fra KI Energi-appens eget API (`/hus`, `/husinnstillinger`): status, forklaring, bryter/effekt, legionella, dager siden varm og boost. Boost/Avbryt/Tving går til appens `/bereder`; svarer ikke API-et brukes Energimotorens `ki_bereder_*`-capabilities og `ki_bereder_overstyr` (boost = på 2 t). Energimotoren kjennes også på det nye driverId-formatet `homey:app:no.kristo.kienergi:energimotor`.
- **Oppstart som Home Assistant/Homey:** appens merke midt på og «Et prosjekt fra Skjold Lab» med Skjold Lab-merket nederst – både i splash-bildet (iOS og Android, `node app/scripts/icons.mjs`) og på lasteskjermen etterpå.
- **Hjem-fanen:** standardoppsettet har kamera-flisen over gjøremål til høyre (sveip-gruppen står der første kort i rekkefølgen står). Kamera og Gjøremål vises alltid – også uten kamera/liste (Homey) med «Velg kamera»/«Velg liste»; kan fortsatt skjules i Tilpass Hjem.
- **Fliser – statusfliser:** Sikkerhet (ring, ulåst/åpne), Trygghet (røyk/lekkasje/gass, «OK»-ring), Klima (− søyler +), Apparater (antall på / totalt + bryter), Lys (antall, skjult som standard), Media (spill/pause med equalizer, skjult som standard), Energi (ring i W/kW, `energy_max`) og Elbillader (måler, `charger_max`). Alt fylles ut automatisk; velg andre entiteter i Tilpass.
- **Navbar og «spilles nå»:** krymper ikke lenger når du scroller (effekten og valget «Krymp ved scrolling» er fjernet).
- **Bekreftelsespiller** («Alle lys slått av», «Lagret» …) er av som standard. Feilmeldinger vises fortsatt; pillen kan slås på igjen i Tilpass Hjem → Faner.
- **Prosa:** «og vi bruker … W» bruker husets effektmåler også uten KI Rom (AMS/HAN, KI Energi, Homey) – samme sensor som Strøm-popupen.
- **Modellen:** valg for Hjem-visning (Standard/Fliser), og Homey-demoen har strømmåler, strømpris og tre personer med bilder.
- **Homey:** profilbilder som data-URI vises (ikke bare nettadresser).
- **Homey – eget navn, ikon og bakgrunnsfarge per Homey:** blyanten ved hver Homey i «Velg Homey» og i Innstillinger → Homeyer åpner «Tilpass <Homey>». Vises i «Bytt sted», Innstillinger og som stedsnavn. Lagres i appen (egen nøkkel), så en ny innlogging visker det ikke ut.
- **Større hilsen i headeren:** «👋 Navn!» holder full størrelse (44 px) – personbildene krymper/overlapper først (ned til 32 px, så færre bilder og «+N»), og teksten krymper bare når ikke engang det er nok. Med fast tittelstørrelse skjules ▾ før hilsenen brytes til to linjer. Tittelstørrelsen kan nå settes opp til 56 px. Demoens standard er «Hilsen» (ikke «Stor hilsen» med 26 px); det gamle standardoppsettet skrives om én gang.
- **Homey – Klima finner KI Energi:** app-ID-en leses også fra `driverUri`/`ownerUri` (noen svar har bare drivernavnet i `driverId`, så KI Energi ble aldri funnet), og Energimotoren kjennes på `ki_motor_status`. Er appen ikke installert på Homeyen, står det det i stedet for «Venter på KI Energi», og knappen åpner Homey-apper (ikke «Finnes ikke i Homey-appen»). Teksten er nå også på engelsk.
- **Homey – flere Homeyer fra kontoen:** en ny innlogging fjerner aldri Homeyer fra lista, og Homeyer som aldri er logget inn får ikke lenger den forrige Homeyens innlogging. Etter innloggingen står det hvilken Homey du fikk tilgang til – og om Homey-innloggingen ga samme Homey igjen (velg en annen i lista i innloggingen).

## 1.13.5 · Fliser – ny Hjem-visning, ny navbar og ingen zoom
- **Fliser:** ny Hjem-visning med rutenett – lås og alarm som piller, rom med temperatur, fukt og termostat-stepper, strømpris med søyler, vær med kurve, musikk (rosa når den spiller, spill/pause), støvsuger (Start/Stopp), alle lys (gul når noe er på, bryter), elbil (rekkevidde og batteri) og ventilasjon (nivå 1–3). Etasjefanene viser romflisene i etasjen. Alt fylles ut automatisk fra Home Assistant / Homey.
- **Navbar som standard:** Støvsuger · Strøm · Musikk · Tesla · Server · Innstillinger (hver bare når popupen finnes; ellers fylles den opp med Sprinkler, Klima og Ruter). En navbar du allerede har satt opp, endres ikke. Gjelder nå også det genererte dashbordet (strategien satte før en egen knapperekke).
- **Ingen zoom i iOS-appen:** knip og dobbelttrykk zoomer aldri (også på sider som ikke sier det selv).
- **Prosa:** temperaturen skrives med komma (13,8°) på norsk, og «1 light» i entall på engelsk.
- Velg mellom **Standard** og **Fliser** i veiviseren («Velg et uttrykk») og senere under Tilpass → Tema («Hjem-visning»).

## 1.13.4 · Flere Homeyer, nytt app-ikon og ingen zoom
- **Flere Homeyer fra Homey-kontoen:** Homey gir tilgang til én Homey per innlogging. «Legg til en Homey til» starter alltid en ny innlogging – velg en annen Homey hver gang. Hver Homey beholder sin egen innlogging, og en Homey uten egen innlogging åpner innloggingen når du trykker på den.
- **Velkomstskjermen:** lista over Homeyer kuttes ikke lenger nederst.
- **Ingen zoom:** dobbelttrykk og knip zoomer ikke lenger i appen.
- **Tilpass → Navbar:** luft mellom «Plassering» og bryterne, og «Angre»-meldingen ligger nederst mens arket er åpent.
- **Klima:** mangler KI Energi Energimotor-enheten, står det hvordan den legges til i Homey.
- **Nytt app-ikon:** hus med rosa tak og dashbord-fliser (iOS, Android, splash og web).

## 1.13.3 · Homey-appene KI Energi, KI Utelys og OpenSprinkler
- **KI Energi i Homey-appen:** Energimotoren fra KI Energi-appen (`no.kristo.kienergi`) gir nå `sensor.ki_energi_status` som i HA-integrasjonen (sonen fra statusteksten, timens grense, brukt, tillatt og forventet effekt, forklaring, modus) – Klima viser ikke lenger «Venter på KI Energi».
- **KI Utelys i Homey-appen:** Utelys-fanen i Lys leser KI Utelys-appen (`no.kristo.utelys`): automatikken (av/på skrives tilbake til appen), neste tenning og slukking («I dag 16:23» / «I morgen 07:10» → tidspunkt) og status. «Mangler tid» er oversatt.
- **OpenSprinkler i Homey-appen:** Vanning leser OpenSprinkler-appen (`no.kristo.opensprinkler`) i samme form som HA-integrasjonen: hver sone med status og tid igjen, kontrolleren som kontroller (ikke som en sone som «vanner»), regnforsinkelse. Kjør bruker sonens hurtigknapp nærmest valgt tid, Stopp stopper sonene.
- **Bytt sted:** Homeyen får navnet fra Homey-kontoen (ikke «Homey»), og radene holder seg innenfor menyen («Fra Homey-kontoen»).
- **Navbar:** «Krymp ved scrolling» kan slås av i Tilpass → Navbar.
- **Tilpass-arket** starter like langt ned som de andre arkene (ikke rett under statuslinja), og teksten nederst er sentrert. «1 skjerm», ikke «1 skjermer».
- **Rom-popup:** ikon-sirkelen i headeren har fast størrelse (iOS tegnet den kuttet).
- **Tilpass media:** nytt oppsett – tekstfaner (Faner · TV · Musikk), spillerne som én liste (hold og dra håndtaket for rekkefølgen, øye = vis/skjul, nr. 1 vises først), og trykk på en spiller åpner dens egen side med «spilles nå», «Vises som» (Musikk · TV · Skjul · Auto), alle innstillingene og «Nullstill denne spilleren». Felles valg ligger under lista.

## 1.13.2 · Spoling med pilene i Homey-appen
- **Homey-apper med Homey-konto:** en Web API-klient får bare `homey.app.readonly`, så innstillingene til appene (KI Strøm, Smart utelys …) kunne ikke endres. Nå kan du legge til en API-nøkkel (med «Apper») på en konto-Homey: Innstillinger → Homey-apper → «Legg til API-nøkkel». Nøkkelen sjekkes mot Homeyen og brukes som økt, hjemme og ute. Appens egen side tilbyr nøkkelen når et kall mangler tilgang.
- Onboarding (Homey-klient): kryss av for alle scopes, og forklaring om apper.
- **Flere hjem fra Homey-kontoen:** «Hent fra Homey-kontoen» i «Bytt sted»-menyen og under Innstillinger → Homeyer (logger inn med Homey-kontoen eller henter lista på nytt, og legger til alle Homeyene).
- **TestFlight:** skriptet skriver versjonen (package.json) og byggnummeret (tidspunkt) inn i Xcode-prosjektet også med `--xcode`, så et bygg fra Xcode blir f.eks. 1.13.2 (202612111620) og ikke 1.0 (n). `ITSAppUsesNonExemptEncryption = false` i Info.plist – byggene venter ikke på eksportspørsmålet.
- **Homey-apper uten tilgang:** mangler innloggingen tilgang til apper (403), viser lista likevel appene enhetene kommer fra, med forklaring (kryss av `homey.app.readonly` på klienten / legg til API-nøkkel) i stedet for en tom side.
- **Homey-høyttalere/TV:** `speaker_position` som kan settes gir nå spolestøtte (SEEK), så hold ◀/▶ (spolepillen), −10/+10 i mini-spilleren og ⟲/⟳ i Rom virker – `media_seek` skriver `speaker_position`.
- **Statuslinja i iOS-appen** tar fargen fra det som ligger øverst (panel, ark, innstillinger, lys modus) – ingen skillestripe mellom statuslinja og toppen; teksten i statuslinja blir mørk på lys bakgrunn. Krever nytt iOS-bygg.
- **Tilpass-arket:** feltet med dra-håndtaket har samme farge som resten av arket (ingen «to sider»).
- **Stedsmerket på avatarene i headeren:** ikonet holder fast størrelse inni sirkelen (iOS tegnet det for stort).
- **Pilene på touch (iPad):** `touch-action: none` på spoleknappene, så iOS ikke avbryter holdet (pointercancel) før pillen åpnes.

## 1.13.1 · TestFlight-skriptet
- `ios-testflight.sh` forkaster lokale byggfiler (`dist/ki-msh.js`, frontend-kopien) før `git pull`, så pull ikke stopper etter et tidligere bygg.

## 1.13.0 · Fiks 69: Homey-konto, flere Homeyer, 3D-printere og rettelser
- **Homey-appen · flere Homeyer:** «Bytt sted» i headeren lister Homeyene appen kjenner + «Legg til Homey». «Logg inn med Homey-konto» (Athom OAuth) henter alle Homeyene på kontoen; IP + API-nøkkel virker fortsatt.
- **Fjerntilgang:** lokal adresse hjemme, ellers Homey-skyen (`https://<homeyId>.connect.athom.com`) – automatisk, også med API-nøkkel.
- **Innstillinger i Homey-appen:** egen side med Tilpass (Hjem, navbar, header, Tilpass alt), Homeyer og Homey-apper.
- **Egne capabilities fra Homey-apper** blir sensor/number/select/switch/binary_sensor. KI Energi-appen gir `*.ki_energi_<nøkkel>` (platform `ki_energi`) så Klima finner den.
- **3D-printer-popupen** viser alle printerne (f.eks. Bambu Lab og Creality K2) med velger øverst.
- **Header:** personbildene krymper/overlapper og viser «+N» i stedet for å havne på egen rad under navnet.
- **More-info:** trykket/holdet som åpnet arket treffer ikke slideren lenger; hold markerer ikke tekst.
- **TestFlight-skriptet** finner Apple-teamet selv (sertifikatet, `KI_TEAM` eller `~/.ki-msh-team`).

## 1.12.1 · Docs-ikon og TestFlight-skript
- `docs/images/icon.svg`/`icon.png` (README og HACS) og `icon.svg` bruker det nye Skjold Lab-merket. `node app/scripts/icons.mjs` lager dem sammen med app-ikonene.
- `bash app/scripts/ios-testflight.sh [homey] [--xcode]` bygger iOS-appen og laster den opp til TestFlight fra en Mac. Byggnummeret settes til tidspunktet.

## 1.12.0 · Fiks 68: header, navbar, popups og mini-spiller på mobil
- **Header:** navnet og personbildene står på samme linje. Har navnet ikke plass, krymper bildene og overlapper hverandre (med ring) før de flyttes til egen rad (`src/20-hjem-header.js`, `fixedSteps`).
- **Prosa:** «Det er 21 lys på» heter nå «Vi har 21 lys på» (engelsk «We have 21 lights on», ikke «It is …»).
- **Glimt-boblen** på Hjem er borte. Glimt åpnes fra Innstillinger, og boblen kan slås på igjen der («Glimt-knappen på Hjem», ny nøkkel `bubble2`, av som standard).
- **Navbaren på iPhone** står lavere, ca. 24 pt fra kanten som Apples fanelinje (var 46 pt): safe area − 14 px (min. 8) + 4 px.
- **Mini-spilleren** vises ikke i rom-popups (`mini.hide_in_rooms: false` slår det av).
- **Popupene** starter høyere på mobil, rett under hilsenen: `margin_top_mobile` 50 → 20 px.

## 1.11.0 · Nytt app-ikon i Skjold Lab-formspråket
- **Nytt ikon for KI MSH og KI MSH Homey** i samme formspråk som Skjold Lab: fem avrundede staver i lys (`#F2F2EE`) med gull (`#D9A441`) i midten, på `#151516`. Skjold-merket henger ned som et skjold. KI MSH står opp som en husgavl, og gull-staven er delt i en dør nede og et lys i mønet.
- `node app/scripts/icons.mjs` lager alt fra én kilde: iOS AppIcon (uten alfa) og Splash, Android-mipmaps (vanlig, rund, adaptiv forgrunn/bakgrunn) og alle splash-størrelser, `app/assets/*`, og `app/prototype/icon.svg` (onboarding/web i begge appene). KI MSH Homey får ikonet via `native.mjs`.

## 1.10.0 · Liquid Glass med Apple-fjær · Homey-apper i KI MSH Homey
- **Liquid Glass uten hakking** (Fiks 67, `src/00-base.js`). Animasjonene følger nå Apples egen oppskrift: SwiftUI `Spring(duration:bounce:)`, `.glassEffect(.interactive())` og `GlassEffectTransition`. Alt animeres med `transform` og `opacity` på kompositoren. Utseendet er det samme.
  - **`MSH.spring({ duration, bounce })`** er Apples fjærformel (ω0 = 2π/varighet, ζ = 1 − sprett). Den gir CSS `linear()`-easing, varighet og p(t).
    - `:root` får `--ki-spring-smooth/-snappy/-bouncy` (+ `-d`) til CSS-overganger.
  - **Linsen** (trykk og dra mellom faner/segmenter):
    - Den flyttes og strekkes bare med `translate`/`scale`, ikke `left/top/width/height`, så det blir ingen layout per frame.
    - Den har ingen `backdrop-filter` mens den beveger seg.
    - Gelé-morfen er samplet fra fjæra: den løftes, strekkes i fartsretningen og setter seg med sprett.
  - **Trykk på glass:** lyset er et eget lag som bare tones (glassflaten tegnes ikke om). Knappen fjærer med `.snappy`/`.bouncy`. Glassflaten slås opp én gang (WeakMap), ikke med `getComputedStyle` på hele stien ved hvert trykk.
  - **Glansen som følger telefonen** oppdateres bare når skjermen er i ro: maks hvert 250. ms, ved minst 2° endring, aldri under dra eller scroll.
  - **Navbar-indikatoren**, Hjem-headerens segment og Media-segmentet flyttes med `transform`/`translate` og fjær. Indikatoren har ingen blur.
  - **«Mer»-menyen** materialiseres med opasitet + skala og fjær, uten `filter: blur`-animasjon.
  - Test: `node test/glass67-check.mjs`. Den sjekker fjærformelen, at linsen bare animeres med transform, ingen blur på linsen, og trykk-lyset.
- **Homey-apper i KI MSH Homey** (Fiks 67 B, `src/69j-homey-apps.js`). Innstillinger i Homey-appen åpner «Homey-apper»:
  - Mine apper (`no.kristo.*`) ligger øverst, med søk, versjon og status (krasjet, oppdatering).
  - Hver app har status, en av/på-bryter og «Start på nytt». Under «Lagrede verdier» kan alt appen har lagret redigeres: av/på, tall, tekst og JSON. Verdier kan også legges til og fjernes.
  - **Appens egen innstillingsside** (samme som i Homey-appen) kjører i en sandkasse-iframe som aldri når API-nøkkelen. En liten Homey-bro erstatter `/homey.js`: `Homey.get/set/unset`, `Homey.api` (appens Web API), `Homey.__` + `data-i18n`, alert/confirm og `ready`.
    - Sidene til våre egne apper følger med appen: Smart utelys, OpenSprinkler, Squeezebox, Yale lokal Bluetooth og UniFi Access. De hentes med `app-homey/scripts/vendor-apps.mjs`.
    - Andre apper bruker Homeys egen side om den finnes, ellers den generelle editoren.
  - `live-homey.js` har fått `homey/apps` og `homey/app/settings|setting/set|setting/unset|restart|enable|api|page` (Homey Web API `manager/apps`, `/api/app/<id>/…`).
  - API-nøkkelen må ha tilgangen «Apper». Mangler den, sier appen det tydelig.
  - Test: `node test/homey-check.mjs` (87/87).

## 1.9.0 · KI MSH Homey – egen app for Homey Pro
- **Ny app `app-homey/`** («KI MSH Homey», `no.kristo.kimsh.homey`): samme dashbord som HA-appen, med Homey Pro som datakilde. Den kan ligge ved siden av HA-appen.
  - `src/` kjøres uendret. `app-homey/web/live-homey.js` lager det samme `hass`-objektet fra Homeys lokale Web API:
    - enheter og capabilities blir entiteter
    - soner blir områder og etasjer
    - flows blir scener og skript, brukere blir personer, logikk-variabler blir hjelpere
    - Insights gir historikk og statistikk
    - met.no gir `weather.home` med prognose, og `sun.sun` regnes ut fra Homeys posisjon
  - Live-oppdateringer går over Homeys socket.io. Uten socket hentes data hvert 4. sekund.
  - Tjenestekall blir skriving av capabilities: lysstyrke, farge, fargetemperatur, termostat, gardiner, lås, alarm, høyttaler og støvsuger.
  - Entitets-ID-ene huskes per Homey-ID, så oppsettet holder selv om enheter får nye navn.
- **Onboarding** (norsk/engelsk): Velkommen → Finn Homey (IP) → API-nøkkel → Klar. «Prøv demo uten Homey» finnes også.
- **Felles runtime:** `app/prototype/ki/runtime.html` har fått `?homey`. Uten den virker HA-appen som før.
- **Native prosjekter:** `android/` og `ios/` lages fra HA-appens native prosjekter med eget navn og appId (`npm run native`), så de holdes like.
- **CI:** `.github/workflows/app-homey.yml` kjører testene og bygger APK, simulator-app og usignert `.ipa`. Ved en release legges filene ved.
- **Test:** `node test/homey-check.mjs` sjekker husmodellen, tjenestekall, historikk og hele appen ende til ende mot en falsk Homey (`test/mock-homey.mjs`). Resultat: 70 av 70 sjekker OK.

## 1.8.1 · Språkvalg i veiviseren
- Første steg i veiviseren («Velkommen hjem») har nå valget Norsk · English. Valget gjelder med en gang og er det samme som i Tilpass → Språk og navn (CLAUDE.md: språkvalget skal ligge i onboarding).

## 1.8.0 · Nytt Tilpass-senter, veiviser og redigering på Hjem
- **Hvorfor det nye Tilpass-senteret ikke viste seg** (Fiks 26.1):
  - 25.3 var aldri bygget, fordi designfilen `Tilpass.dc.html` manglet i repoet.
  - Bygget, ressurs-URL-en (`?v=`) og PWA-bufferen var ikke årsaken. Det finnes ingen egen service worker eller cache for kortene.
  - `?v=`-sjekken i `build.mjs` ga en falsk advarsel. Den er rettet.
- **Tilpass-senteret** (Fiks 25.3, `src/70-tilpass-senter.js`, fasit `design/Tilpass.dc.html`):
  - Åpnes som helskjerm-ark med søk og snarveiene «Rediger på Hjem» og «Veiviser».
  - Har fire grupper: Utseende, Hjem, Huset, og Verdier og skjermer. Til sammen ti sider: tema, språk og navn, header, faner og kort, navbar, rom, personer, popups, grenser og verdier, og kiosk.
  - Endringer lagres med en gang i kortenes egen config i ki-store.
  - Hver endring kan angres med «Angre» i toasten, og toppen viser «Lagrer…» → «Lagret».
  - Rader flyttes ved å dra i håndtaket, på touch og med mus.
  - Rom-arket viser hvilke sensorer som brukes. Du kan bytte dem, og valget lagres som `overrides`.
  - **Installatørmodus** (per bruker) viser entitets-ID-er og gir eksport og import av oppsettet.
  - **«Lås for kunden»** låser alt unntatt tema og kort.
- **Veiviseren** (`ki-setup-wizard`) har stegene Velkommen, Rom, Personer, Tema og Ferdig.
  - Den starter selv for en ny bruker uten lagret oppsett, og erstatter den gamle første oppstarten.
  - Den kan også startes fra snarveien «Veiviser» i senteret.
- **Rediger Hjem:** hold inne en blokk på Hjem i 450 ms. Da kan du flytte, skjule og tilpasse kortene og legge til nye.
  - Romkortene i fanekortet har sitt eget langt trykk og er unntatt.
- **Alt går til senteret** (Fiks 26.2):
  - Disse åpner nå samme senter: `tune` i headeren, «Tilpass» i Mer og én rad «Tilpass» i Innstillinger (som erstatter listen «Tilpass dashbordet» med fem rader).
  - De gamle editorene for navbar, header og kiosk åpnes ikke lenger. `ki-open-editor` med navbar, header eller kiosk går til senterets sider.
- **Versjon og byggetidspunkt** står under «Om» i Innstillinger og i konsollen ved oppstart (Fiks 26.3).
- Begrensninger:
  - Fargevalget slår bare ut der kortene bruker `var(--pink)`.
  - Tetthet og hjørner setter `--ki-gap` og `--ki-radius`, som foreløpig få kort bruker.
  - Nynorsk har ingen ordbok ennå. Valget viser en melding, og bokmål brukes.
  - Sensorvalg for lys og bevegelse i rom-arket, og kortenes størrelse, navn og «Vises» i kort-arket, lagres, men brukes ikke av kortene ennå.
- Ny test: `test/tilpass26-check.mjs`.

## 1.7.2 · Svevende navbar på iPhone, ingen komma i Innstillinger
- **Navbaren svever på iPhone** (Fiks 25.2). Det var tre feil:
  - Avstanden fra bunnen tok ikke med safe area.
  - Standardavstanden på iPhone var 0 px.
  - Navbaren lå inni kortet, så en forelder med `transform`/`contain` (panel-visning, Bubble) kunne gjøre `position: fixed` relativ til forelderen.
  Nå ligger den alltid direkte i `document.body`, 12 px over hjem-streken, og står fast når du ruller og etter at en popup er åpnet og lukket. Mini-spilleren følger med.
- **Plassering i «Tilpass navbar»:** *Svevende* (standard) eller *Fast i bunnen* (den gamle plasseringen uten safe area).
- `viewport-fit=cover` legges til i viewport-meta hvis den mangler, så safe area virker.
- Navbar og mini-spiller skjules mens et tekstfelt har fokus på touch, så de ikke ligger over tastaturet.
- **Ingen komma mellom radene i «Tilpass dashbordet»** (Innstillinger, Fiks 25.1). Radene ble satt sammen uten `.join('')`, og felles `ui.group` tåler nå arrayer. Ny test (`test/komma25-check.mjs`) leter etter løse komma i alle popups, Tilpass-ark og HA-sider.

## 1.7.1 · Alle rom fra HA, live ved registerendringer
- **Alle områder får rom-popup** (Fiks 24.3), også de uten synlige entiteter. Romkortet viser da «Velg entitet». Bare eksplisitt ekskluderte områder (`exclude_areas` / `areas: { id: false }`) holdes ute. Entiteter tilordnes fortsatt via enheten når entiteten ikke har eget område.
- **Nye rom uten omlasting:** strategien lytter på område-, enhet-, entitet- og etasjeregisteret og genererer popupene på nytt (debounce 1 s). Med KI MSH-integrasjonen kommer det samme også via `ki_msh/hus/abonner`.
- Testene bruker Playwrights egen Chromium (fast sti fantes ikke i nye containere; `KI_CHROME` overstyrer).
- Testene virker med Bubble Card 3.4.3: test-mocken svarer på `frontend/get_icons` som HA. Et tomt svar fikk Bubble Card 3.4.3 til å hente ikonene og tegne alle kortene på nytt i det uendelige, og popupene hang (gjelder bare testene, ikke HA).

## 1.7.0 · Runde 2 · Enhetlige Tilpass-menyer, jevnere animasjoner, integrasjonen henter inn huset
**Tilpass-menyene**
- Én felles bryter (`MSH.tp.sw`: 50×30 spor, hvit knott med fjær, «Reduser bevegelse») i alle Tilpass-ark og editorer. På-fargen er arkets egen (rosa eller designets gradient). Bryterne inni popupene (Server, Tesla, Klima-varslinger) er som i designet.
- Én liste over Tilpass-oppføringene (`MSH.tp.entries`) med ikon og forklaring, brukt i Tilpass-arket, Innstillinger og HA-hub-en, så navn og forklaring er like overalt.
- **Navbar:** «Plassering» som egen seksjon. Sjeldne valg ligger under «Avansert» (lukket): plass til navbaren, korte bekreftelser, «Tilpass» i Mer-menyen for brukere uten admin, og visning av handlingsvalg. Tydeligere tekster: «I Mer-menyen», «Når du trykker / holder inne», «Gjelder bare denne enheten (navn)». «Liquid glass» heter nå «Glass» («Glass i menyer og Tilpass-ark»).
- **Tilpass-arket, PC, Server, Tilpass alt og Analyse** bruker felles header (`MSH.tp.head`), seksjonstitler (`MSH.tp.SEC`), grupper og chips. PC-arket har språkvalg (Norsk/English) og «Bytt til mobilvisning». «Tilpass alt»: «Steg n av 13 · lagres straks», og første steg heter «Hva skal med».
- Ordbruk: «Nullstill» overalt (ikke «Tilbakestill»), «Tilpass server» og «Tilpass innstillinger» med liten forbokstav. Hurtigpanelets sveip-valg forklarer hva de gjør («Hvor langt du må dra» …).
- Kosmetikk: grå reservefarger utenfor paletten er byttet til temaets gråtoner (hurtigpanelet, Tilpass alt), og tekst på rosa er `--ki-on-accent`. Ark-bakgrunnen er `--ki-popup`.

**Animasjoner**
- Trykk-skalering virker igjen i lister som glir inn (`animation-fill-mode: backwards` i stedet for `both` i HA-innstillingene, handlingsvelgeren og varslingsreglene).
- Tilpass-arkene glir helt ut før de fjernes (`transitionend`, ikke fast 250 ms mot en utgang på 240 ms).
- «Reduser bevegelse» gjelder alle kort (`MSH.BASE_CSS`). Lastesirkler snurrer fortsatt, også i Ytelsesmodus.
- Glansen som følger telefonen beregnes bare når glass-temaet er på og Ytelsesmodus er av (før ble hele dokumentet restylet på hver bevegelse).
- Nedtellingslinja (Hjem → Apparater) bruker `scaleX` i stedet for bredde, og media-prikkene animerer bare bredde og farge (ikke `all`).

**Integrasjonen**
- **Kilder** (`kilder.py`): KI Rom (romsensorene fra registeret), KI Energi (`unique_id` → entitets-ID, status, tjenester), bryterne fra KI Varslinger m.fl., HAs Energi-oppsett og strømprissensoren samles i husmodellen. Legger du til eller fjerner KI Rom, lastes eller bygges modellen på nytt.
- **Husmodellen** (`ki_msh/hus`): rom med KI Rom-data, HAs klimasensorer for området, bilde og aliaser, samt `kilder`, `energi`, `reserve` og `rev`. `ki_msh/hus/abonner` sender den på nytt når noe endres. Totalen for «Hele huset» regnes ut med 1 s forsinkelse.
- **Frontend** (`src/01b-hus.js`, `MSH.hus`): strategien lager rom-popups bare for rommene som er valgt i integrasjonen. Reservesensorene kommer fra Konfigurer → Kilder; de gjettede `sensor.hus_temperature`/`sensor.hus_fuktighet` er fjernet. `MSH.kiRom` og KI Energi-oppslaget bruker integrasjonens kart (virker også for brukere som ikke er admin). Nye rom og enheter gir nye popups uten omlasting. Uten integrasjonen virker alt som før.
- **Felles lager** (`store.py`, `ki_msh/lager/*`): «Lagring: Felles for alle» (standard) gjør Tilpass-valgene like for alle brukere. ki-store bruker lageret automatisk og laster opp det eksisterende oppsettet første gang. «Per Home Assistant-bruker» beholder `user_data`.
- **Oppsett:** adressen gjøres om til en gyldig URL (æøå håndteres), og du får feilmelding hvis den er ugyldig eller opptatt. Nytt steg «Kilder» (reservesensorer for temperatur og fukt, strømpris). Tømte valg fjernes fra innstillingene. Etter oppsettet får du en velkomstmelding med lenke til dashbordet.
- **Ryddig:** bundelen får innholdshash i URL-en (`?v=<versjon>-<hash>`), Bubble Card fra CDN fjernes når den ikke trengs lenger, og integrasjonens JS avregistreres ved utlasting. Ved fjerning slettes også det felles lageret og reparasjonsmeldingene. Bubble Card-CDN er låst til `v3.4.2`. `sensor.ki_msh` lagrer ikke store attributter i historikken.
- **Tester:** `tests/test_runde2.py` (URL-er, innstillinger, KI Energi-kart, lager, websocket) og `test/runde2-check.mjs` (frontend med og uten integrasjonen, felles lager, live-oppdatering, felles kontroller, ark som lukkes).
**Feil funnet da hele testsuiten ble gjennomgått** (37 sjekker feilet også på main)
- Trykk på et Tilpass-ark som ligger over en åpen popup (f.eks. håndtaket i «Tilpass lys») lukket popupen bak. «Trykk over popupen lukker den» kjente ikke igjen `<ki-overlay-root>`.
- Hurtigpanelets bakteppe hadde `backdrop-filter: blur(0px)` hele tiden. Det gir et eget GPU-lag, også i Ytelsesmodus. Nå blurer det bare mens panelet står åpent, og aldri i Ytelsesmodus.
- Raskere popup-åpning på Android: statuslinjefargen regnes ikke ut på nytt ved hver Vær-tegning eller midt i animasjonen, og karusellene (Vær, Rom, Kalender) tvinger ikke layout ved oppstart eller hash-bytte.
- Raskere oppstart: ki-store henter husmodellen og brukeroppsettet samtidig, og første utfylling av Hjem-fanene lagres uten ny tegning.
- Vær skjuler navbaren etter samme regel overalt (`MSH.vaerScene`). En lesing av «Liquid Glass-animasjon» skriver ikke lenger til localStorage.
- 30 utdaterte tester er oppdatert etter Fiks 60–66, Claude Design og Runde 2 (tekster, header, bryterstørrelse, Vær på Android, Planter som generert popup, datouavhengig kalender). Grensen for bundelstørrelse er hevet til 5,5 MB. Sammenligningen mot ki-cards hoppes over når den ikke finnes.
- Testoppsettet (`test/harness.html`) følger `hass.themes.darkMode` som i HA. Før fulgte det Playwrights lyse `prefers-color-scheme`, og noen sjekker kjørte derfor i lys modus.

## 1.6.0 · KI MSH som integrasjon + Claude Design 23.10.2026 (runde 2)
**KI MSH er nå en Home Assistant-integrasjon** (`custom_components/ki_msh/`, HACS-type *Integration*). Se README → Installasjon for flytting fra plugin-utgaven.
- **Kortene** serveres fra integrasjonen (`/ki_msh_static/ki-msh.js?v=<versjon>`) og lastes på alle sider – ingen Lovelace-ressurs. Den gamle ressursen til `ki-msh.js` (HACS-plugin eller `/local/`) fjernes automatisk. Bubble Card lastes fra jsDelivr når den mangler (Konfigurer → Kort: auto/cdn/av).
- **Dashbordet lages automatisk** på `/ki-msh` med strategien `custom:ki-dashboard` (navn, ikon, adresse, sidepanel, bare admin). Strategien skrives bare når lageret er tomt – egne endringer beholdes. `ki_msh.lag_dashbord` skriver den på nytt; fjernes integrasjonen, slettes dashbordet.
- **Husmodellen:** `sensor.ki_msh` og websocket `ki_msh/hus` (rom, etasjer, funksjons-popups med `aktiv`/`grunn`). Funksjonslista (`FUNKSJONER` i `const.py`) speiler nå alle `M.FUNCTION_POPUPS` og vilkårene i strategien som regler (domene, plattform, device_class, produsent, regex, attributt, posisjon); `npm run funksjoner` sjekker at hashene er like.
- **Romtellerne fra KI Rom** (`sensor.<rom>_lys` … `_oversikt`) når KI Rom ikke er installert (Automatisk/Alltid/Av).
- **HA 2024.11 → nyeste:** panelet registreres med `show_in_sidebar` bare der HA har parameteren (2024.11/2025.1 ga TypeError), `hass.data["lovelace"]` som dict og `LovelaceData`, `StaticPathConfig` uten den fjernede `register_static_path`, ingen fil-I/O i hendelsesløkken (versjon leses ved import, `exists()` i executor), gammel `extra_js_url` fjernes ved ny versjon uten omstart.
- **Tester:** `tests/` (pytest-homeassistant-custom-component, som ki-rom): `hub._build` med registre, `_finn_funksjoner`, dashbordet lagres bare når lageret er tomt, ingen romtellere når KI Rom er satt opp.
- `npm run build` skriver bundelen også til `custom_components/ki_msh/frontend/ki-msh.js` og setter `version` i `manifest.json` fra `package.json`. `hacs.json` er integrasjon (uten `filename`).

Fra Claude Design (base main 164e2e4):
- **Popup-header:** rom-popups får pille (999px) bak ikon og navn og rund × på 50 px uten kant; funksjons-popups (`data-ki-hdr=plain`, lest fra popupens styles) har ikonet helt til venstre, ingen flate og × uten sirkel (`00-a-theme.js`).
- **Mer-menyen:** «Tilpass» ligger i Innstillinger (under oppdateringskortet) for admin og er fjernet fra menyen; ikke-admin beholder den. Flisene har hel farge bak ikonet, mørkt ikon og navnet i flisens farge (kontrast ≥ 5:1 på navbaren i begge tema). Rettet her: ikonet arvet flisens farge og ble usynlig.
- **Prototypen:** `phu:tesla-*` vendret lokalt (`app/prototype/vendor/phu.js`, kopieres til appen av `build-www.mjs`), andre ikonprefiks via Iconify, dra ned for å oppdatere, oppstartstekst «Laster …».
- **Ikke tatt inn:** `src/00-c-tilpass-ui.js` (bare prototypen, ligger i `app/prototype/src-extra/`), `ki/native.js` (kopieres fra `app/web/`), `*.dc.html`. «Tema: Auto» i `69i` følger fortsatt HAs darkMode i HA (rettelsen fra forrige runde). «Glimt-konto» er bare beskrevet i handoffen – `glimt.js` har ikke leverandøren, og API-et mot Nordlys OS er ikke sjekket (TODO i `69i-ha-app.js`).

## Claude Design 23.10.2026 · HA-innstillinger, mer info, Liquid Glass
Endringer tatt inn fra Claude Design-prosjektet «Home Assistant App» (base main 164e2e4).
- **HA-innstillinger:** «Lag ny» med maler for automasjoner, skript og scener (`src/69f-ha-ny.js`), sider for etiketter og mapper, ekstra paneler/verktøy (`69g`, `69h`), profilkort, «Companion-appen» og «Tilpass dashbordet» i hub-en (`69i-ha-app.js`). Scene fra rom (`69d`). Headeren dekker innhold som ruller under (`69`). «Tema: Auto» følger HAs eget temavalg i HA, telefonen i appen.
- **Mer info-ark:** tannhjul ved ✕ med entitetsinnstillinger (navn, entitets-ID, ikon, område, synlig/aktivert via `config/entity_registry/update`); klima får nøkkeltall og «Sensorer i rommet»; media får nytt toppkort, volum ± og gruppemedlemmer.
- **Navbar / Mer-panel:** nytt menydesign (ikonfliser i farge, utvidet rutenett), og panelets regel som skjuler mini-spilleren fjernes når panelet lukkes.
- **Liquid Glass:** klarere glass, glans som følger telefonen (`--ki-gl-tilt`), lys under fingeren og gelé-morf i segmentrader (`00-base.js`).
- **Popups:** enklere Bubble-header (ingen pille bak ikon/tittel, 34 px tittel, × uten sirkel) (`02-popups.js`).
- **Lysrader:** hold inne 450 ms = mer info for lampen (`08-light-row.js`). Server-menyens «Tilpass …» heter nå «Innstillinger» og åpner HA-innstillingene.
- **App:** SRC-lista i `demo/ki/runtime.html` genereres nå fra `src/` i `app/scripts/build-www.mjs` (manglende `00-c-tilpass.js`, `00-a-lang-en-17/18.js` og `69*-ha-*.js` ga `MSH.tp`/`MSH.ha` = undefined i appen). Prototypen bruker `MSH.ha` i stedet for gamle `ki/ha-settings.js`, har demo-register for etiketter/mapper/entiteter, og Vær holdes under statuslinjen.

## Fiks 66 · Felles kontroller i Tilpass-arkene
- Én slider overalt (`MSH.tp.range`): 6 px spor, rosa fyll fram til verdien, hvit knott – erstatter native `accent-color`-slidere (ulikt utseende på iOS/Android) og de egne variantene i kamera, strømpris, lys, klima, navbar, Hjem og fanehøyde.
- Forvalg under slidere er små, stille snarvalg (rosa tone når valgt) i stedet for en ekstra rad med store piller; valg-chips er like overalt (34 px, valgt = rosa).
- Felles editor: felt i en gruppe har ingen egen flate (ingen boks i boks), skillelinjer mellom feltene, etiketter 14/500, hjelpetekst 12 px med bedre kontrast, tekstfelt 16 px (ingen zoom på iOS) med rosa fokusring.
- Radlister er én gruppe med skillelinjer: Rom-seksjoner, Kort på Hjem, faner i Lys og Strøm, kameraer. Pilknapper/øye uten egne mørke piller.
- «Mellomrom» (ki-spacing-editor) og «Fanehøyde»: slider først, så forvalg; radene skilt med linjer.

## Fiks 66 · Felles Tilpass-design
Alle «Tilpass …»-arkene har nå samme oppbygning (`src/00-c-tilpass.js`, `MSH.tp`).
- **Header:** `[× Avbryt]  Tilpass <navn> / undertittel  [↺ Nullstill]  [Ferdig]` i navbar, header, Hjem, rom og alle
  kortenes editorer, lys, kamera, klima, vær, ringeklokke, kiosk, Tilpass alt, Tesla, strøm, varmepumpe, dørlås,
  garasje, server og PC-oversikten. Titlene skrives likt («Tilpass navbar», ikke «Tilpass · Navbar») og kuttes ikke
  lenger («Tilpass · Hjem · he…»). Undertittelen sier hva arket gjelder, eller om endringer vises live / lagres straks.
- **Avbryt** (×) finnes i alle ark med utkast og forkaster endringene. Ark som lagrer straks har bare «Ferdig».
- **Nullstill** er en rund ikonknapp på samme plass i alle ark som har den.
- **Seksjonstitler** er like overalt: setning, 13/600, sekundærtekst (ingen VERSALER).
- **Navbar:** knappene ligger i én gruppeflate med skillelinjer, som listene i de andre arkene.
- Skjermbilder før/etter: `docs/images/tilpass/`, ta nye med `node test/tilpass-shots.mjs`.
## Fiks 65 · Home Assistant-innstillinger i appen
Målet er at appen kan erstatte Home Assistant-appen for det meste av innstillingene.
- **Hvor:** nederst i Innstillinger (`#settings`, seks snarveier, bare for administratorer, `ha_meny: false` skjuler) og
  som raden «Home Assistant» i Mer → Tilpass. Alt åpnes i ett helhøyt ark med egen sidestabel (`MSH.ha.open(side)`,
  `src/69-ha-config.js`). Sider appen ikke har egen versjon av åpner HAs side.
- **Automasjoner, scener og skript** (`src/69c-ha-auto.js`): lister gruppert i mapper (HAs kategorier), områder eller
  etiketter, med søk, etikettfilter, av/på, kjør, dupliser, slett og «Siste kjøringer» (spor med alle steg).
  Mappe, etiketter og område settes i entitetsregisteret, som i HA. Egne sider for mapper og etiketter.
- **Editor** (`src/69b-ha-blocks.js`): utløsere, betingelser og handlinger som kort med lesbar oppsummering. Skjema for
  alle vanlige typer, nøstede blokker (hvis/så/ellers, velg, gjenta, parallelt, sekvens, og/eller/ikke, vent på utløser),
  tjenestefelt med glidebrytere fra HAs egne felt, test av betingelser og handlinger, YAML per blokk og for hele
  automasjonen. Leser gammelt format (`platform:`/`service:`) og lagrer nytt (eldre HA får gamle nøkler).
- **Scener** (`src/69d-ha-scene.js`): legg til entiteter, «Hent» nåværende tilstand per entitet eller alle, prøv scenen
  (`scene.apply`) og lagre.
- **Oppdateringer, backup og system** (`src/69e-ha-system.js`): installer med backup først, utgivelsesnotater, hopp over,
  «Ta backup og oppdater alt» (Core sist). Backup: lag, last ned, gjenopprett, slett og automatisk plan, oppbevaring,
  innhold og steder. Reparasjoner, logger, start på nytt (sjekker konfigurasjonen først), last inn YAML, generelt og om.
- **Språk:** engelsk i `src/00-a-lang-en-17.js`. Test: `node test/ha65-check.mjs [skjermbildemappe]`.

## Fiks 64 · PC-dashbord (prompt v8)
Designet ligger i `design/PC-dashbord.dc.html`.
- **Valg:** ny rad «Dashbord på PC» i Tilpass-arket (Hjem). Den bytter `localStorage['ki-pc-oppsett']` mellom `pc` og
  `mobil` (`MSH.pc`). `msh-hjem-card` viser `msh-pc-card` når valget er `pc` og dashbordflaten er minst 1100 px bred.
  Navbaren skjules da. Smalere skjermer viser alltid mobilvisningen.
- **Oppsett** (`src/68-pc.js`):
  - Helt-panel med bilde (`photo` eller rommets bilde), navn, fire tall og romchips. Trykk på et valgt rom åpner
    rommet i sidepanelet.
  - Bredden dras i høyre kant (300–760 px, dobbeltklikk = 480, `ki-pc-bredde`).
  - Fanerad med flytende glass og hold-og-dra (felles `MSH.tabRow`, `tab_order` speilet i `ki-pc-faner`).
  - Dato og klokke, varsler (hurtigpanelet) og profil.
- **Faner:** Oversikt, Klima, Energi, Sikkerhet, Enheter og Rom og apper, med kortene fra designet. Alle tall kommer fra
  de samme entitetene som mobilkortene (`src/68-pc-data.js`, `MSH.pcData`): rom/klima, vær, strømpris, HAs
  Energi-oppsett, alarm, personer, kamera og device_class. Mangler noe, vises «–».
  - Varmepumpe −/+ og modus, alarmmodus og «Slå av alt» (to trykk) styrer HA direkte.
- **Sidepanel:** popupens eget kort tegnes innebygd i et portalt panel (`embedded`), uten Bubble-header. Det gir ingen
  dobbel X og ingen fargeskille (`--ki-popup`). «Åpne i egen fane» åpner den vanlige popupen. Popups som ikke finnes,
  får ingen flis i «Rom og apper».
- **Søk:** maks 40 treff. Enter åpner første treff, og Esc lukker.
- **Tilpass oversikten:** Språk, Dashbord på PC, Tilpass alt, Tilpass Hjem og Innstillinger, pluss «Kort i oversikten»
  (`ki-pc-kort`).
- **Analyse:** 7 / 30 / 90 dager / 1 år (52 uker) fra `recorder/statistics_during_period`.
- **Språk:** engelsk i `src/00-a-lang-en-16.js`. Test: `node test/v8-check.mjs`.

## Fiks 63 · Besøkskart for arildkristo.com (prompt v7)
Designet ligger i `design/Besokskart.html` og `design/Server v6.dc.html`.
- **«Besøk på kart»** (`src/58c-server-cf.js`): nytt kort på underfanen Besøk, under «Besøkende» og over listene.
  - Verdenskart i Natural Earth-projeksjon, uten Antarktis, 1,9 : 1.
  - Geometrien er `world-atlas@2.0.2/countries-110m.json` fra jsDelivr. Den lastes én gang, første gang kortet vises.
  - d3-geo og topojson-client er bygget inn i `src/vendor/geo-no.js` (`window.KI_GEO`, 22 KB).
- **Farger:** land med besøk er rosa, med opasitet 0,25–1 på kvadratrotskala. Land uten besøk er grå.
- **Trykk:** trykk på et land gir hvit kant og «Land · N besøk · X %». Trykk på samme land eller havet gir «N land · N besøk».
  Forklaringen 0 → maks står nede til høyre.
- **Data:** attributtet `land` på toppland-sensoren (`[{ kode: 'NO', besok: 3120 }, …]`, ISO alpha-2), oversatt til ISO
  numerisk med en innebygd tabell. `XX`/`T1` hoppes over.
  - Landnavn kommer fra `Intl.DisplayNames` og følger språket.
  - Kan ikke geometrien lastes, vises «Kunne ikke laste kartet».
- **HA-siden:** REST-spørringen `_land` i `packages/ki_cloudflare.yaml` må gi attributtet `land` (`clientCountryName`,
  `limit: 250`, `sum { visits }`). State er uendret.
- **Test:** `node test/v6-check.mjs` del 8. Geometrien leveres fra `node_modules/world-atlas` i testen.

## Fiks 62 · Server: arildkristo.com (Cloudflare), ikon i fanene og «Tilpass server» (prompt v6)
Designfilen ligger i `design/Server v6.dc.html`.
- **1 · arildkristo.com** (`src/58c-server-cf.js`, `MSH.serverCF`): ny vert-fane etter qBittorrent. Den vises bare når
  Cloudflare-sensorene finnes. Sensorene finnes via `unique_id` `ki_arildkristo_*` (fra `hass.entities`, ellers
  `config/entity_registry/list` én gang) og deretter `sensor.ki_arild_kristo_<suffiks>`. Hver nøkkel kan overstyres med
  `overrides.cf_<nøkkel>` i Avansert → «arildkristo.com (Cloudflare)».
  - Chip «Tilkoblet», eller oransje «Feil i spørring» når en status-sensor ikke er `ok`.
  - Toppkortet viser Besøk, Forespørsler og Data (MB). Kort-velgeren viser «N besøk · 24 t».
  - Prosa: «arildkristo.com har hatt … besøk og … forespørsler siste 24 timer.»
- **Underfaner:**
  - Trafikk: veksleren «Siste 24 t / I dag».
  - Besøk: Besøkende, Toppland og Mest besøkte sider. Listene leses fra `"Navn 123 · Navn 45"`, med søyle relativt til
    den største.
  - Ytelse: Svartid og feil, og Hurtiglager med målere.
  - Sikkerhet: Sikkerhet og DNS.
  - Flisene ligger i 2 kolonner, etikettene brytes, og trykk åpner more-info. `unavailable`/`none` vises som «–», og et
    kort uten tilgjengelige sensorer skjules.
- **Historikk:** `recorder/statistics_during_period` med `period: day`.
  - Periode 7 d / 30 d / 90 d / 1 år (52 uker), lagret i `localStorage['ki-cf-periode']`. Siste søyle har full farge,
    resten 55 %. Trykk viser dato og verdi.
  - Tellere viser sum og «snitt § / dag» (over 1000 MB vises som GB). ms/% viser snitt og «maks §», og en uke er snitt.
  - Dataene mellomlagres i 5 min og hentes bare når fanen vises.
- **Statuslinje** per underfane: grønn «Cloudflare · N spørringer ok · oppdateres hvert 30. min», eller oransje varsel med
  feilteksten.
- **2 · Ikon i vert-fanene:** 18 px ikon foran navnet med 6 px mellomrom, i tekstfargen. Standardikoner: Nettverk `router`,
  Proxmox `view_in_ar`, Unraid `dns`, HA `home`, qBittorrent `download`, arildkristo.com `language`. Kort-velgeren bruker
  samme ikon.
- **3 · «Tilpass server»:** tannhjulet åpner et ark øverst i popupen (portalt, mørk bakgrunn; utenfor, ✕ eller Esc lukker).
  - «Faner viser» (`tab_mode`): Ikon og navn / Navn på valgt fane / Bare ikoner. En fane med bare ikon har min-bredde lik
    fanehøyde + 8 og `title` = navnet.
  - «Ikon per server» (`host_icons`): 18 ikoner i 6 kolonner, og «Tilbakestill» vises når ikonet er endret.
  - Lagres i kortets config (speilet i `localStorage['ki-server-tilpass']`). Samme valg finnes i GUI-editoren
    (Visning → «Faner viser», Faner → «Ikon per server»).
  - «Flere innstillinger» åpner hele «Tilpass Server»-arket som før.
- **Språk:** engelsk for alt nytt (`src/00-a-lang-en-15.js`). Test: `node test/v6-check.mjs`.

## Fiks 61 · Onboarding v2, servere, strømpris, hurtigpanel og Ringeopptak (prompt v5)
Designfilene ligger i `design/` (Onboarding v2, Ringeopptak, Hurtigpanel, Strømpriser, Ringeklokke og ny Hjem v3).
- **1 · Servere** (`src/06-server.js`, `src/20-hjem-header.js`): pil, meny og bytteknapp vises bare når det finnes mer enn én
  server. Hvert sted kan ha en adresse (`url`), som brukes utenfor Companion-appen. Stedene redigeres i «Tilpass header» og i
  «Tilpass alt» → Servere (første rad = denne serveren).
- **2 · «Tilpass alt» v2** (`src/54b-tilpass-v2.js`): veiviser i 13 steg som erstatter den gamle oversikten og
  første oppstart. Prikkene er klikkbare, «n av 13» viser alle steg, og siste steg har «Endre» per steg. Valgene skrives
  straks til samme config som kortene leser (header, header-profil, navbar, fanekortet, prosa, Søppel, power_price,
  kiosk, enhetsoppsett), så endringene vises med en gang. Den gamle koden finnes som `openOnboardingV1` / `openTilpassAltV1`.
- **3 · Strømpris** (`src/15-strompris-kilde.js`, `26`, `29`, `61`): «Kortet viser» Nord Pool + Norgespris / bare Nord Pool /
  statisk pris (sensor eller fast verdi, «Fast pris» og «Statisk pris»), valuta kr / $ / € / egen med hundredel (øre, cent
  eller egen) på grafaksen. Samme valg i «Tilpass Hjem» → Popups → Strømpris, GUI-editoren og Strøm-popupen → Visning →
  «Prisgraf». Lagring sender `hjem-price`, og kortet og popupen tegnes på nytt.
- **4 · Hurtigpanel**: varsellista scroller jevnt – panelet tar over dragget bare helt øverst (dra ned) eller helt nederst
  (dra opp). Bakgrunnen låses mens panelet er åpent (html/body overflow hidden, overscroll none), og touchmove/hjul
  utenfor `[data-qs-scroll]` stoppes.
- **5 · Lys-søk**: søkefelt øverst i «Slideren styrer» (ID og navn, maks 30 treff), «Bruk denne entiteten» for en gyldig ukjent
  `light.*`. Slideren kaller `light.turn_on` med `brightness_pct`, og `light.turn_off` på 0.
- **6 · Hint**: «Vis hint øverst» i sveip-innstillingene (`hurtigpanel-cfg.hint`), og «Tilbakestill» slår det på igjen.
- **7 · Ringeopptak** (`src/50b-ringeopptak.js`): modal med Video (spill av, spoling, klokkeslett) og Bilder (+0/+2/+4/+6 s),
  merker (Person, Pakke), Se live, Lagre og Del. Åpnes fra ringevarselet i hurtigpanelet («Se opptak», play-merke), fra
  «Opptak» i ringekortet på Hjem og fra det nye «tapt ringing»-kortet. Det vises når ringekortet går ut uten å bli avvist,
  og X fjerner det. Kildene er `rec_clip` og `rec_snaps` i Ringeklokke-kortet, ellers `/local/ringeklokke/klipp.mp4` og
  `bilde_0–3.jpg` eller `image.*`. Mangler fil, vises en plassholder.
- **Språk**: engelsk for alt nytt (`src/00-a-lang-en-14.js`). Test: `node test/v5-check.mjs`.

## Fiks 60 · Rom-slidere, Vær på Android, Planter/Søvn/3D-printer (prompt v4)
- **1 · Gardin-/markise-slidere i Rom** (`src/31-rom.js`): navnet bestemmer bredden og kuttes aldri. I hovedraden er navnet
  `flex: 0 1 auto; max-width: 60 %` og slideren `flex: 1 1 96px; min-width: 96px`. Underradene ligger i ett felles grid
  (`fit-content(60%) minmax(96px, 1fr) auto`, radene `display: contents`), så alle sliderne starter og slutter likt; et langt navn
  gir kortere slidere for alle radene.
- **2 · Vær på Android** (`src/48-vaer.js`, `src/10-navbar.js`): på Android åpnes Vær alltid som vanlig popup (klassisk, ark,
  navbar og mini-spiller synlige), uansett lagret stil – valget lagres fortsatt. Navbaren skjules i `#vaer` bare når værscenen
  faktisk vises (`MSH.vaerScene()`), også på PC/iPad/iPhone med stilen «Klassisk». Merknad i «Tilpass alt» → Vær.
- **3 · Nye popups** (designfilene ligger i `design/`):
  - **Planter** `#planter` (`src/65-planter.js`, `msh-planter-card`): status, neste vanning, Enkel/Avansert, jordfukt med målbånd,
    Lys/Temp/Næring og «Merk som vannet». Autokonfig fra KI Planter (`binary_sensor.<plante>_trenger_vann`), `plant.*` og
    enheter med jordfukt-sensor. Erstatter den importerte `#planter` (`ki-planter-pro-card`).
  - **Søvn** `#sovn` (`src/66-sovn.js`, `msh-sovn-card`): ring per person, hvem sover, Søvn/Vekking, siste 24 timer (historikk
    ved åpning, 5 min cache), vekketid ±15 min, på/av og ukedager.
  - **3D-printer** `#3d-printer` (`src/67-printer.js`, `msh-printer-card`): status, fremdrift, kamera, Pause/Fortsett/Stopp/Lys/
    Strøm, «Skriv ut siste jobb», temperaturer, Avansert og filament (CFS/AMS). `#3d` er alias.
  - Alle tre står i «Mer»-menyen (bare når popupen finnes) og i popup-listene, og er med i `examples/dashboard.yaml`.
    PC/Datamaskiner står fortsatt i `GONE` til designet er klart.
- **4 · Lik bakgrunn:** de nye kortene har gjennomsiktig rot (popupens #282828); de eksisterende hadde det fra før.
- **5 · Mini-spiller** (`src/10-navbar.js`): radio/kanal (`media_content_type` radio/channel) eller uten varighet → ingen
  tidslinje i det utvidede kortet (124 px). Retter også en gammel feil der pause-timeren overskrev den utvidede spilleren.
- **Språk:** engelsk for alt nytt (`src/00-a-lang-en-13.js`); alle kort tegnes på nytt ved språkbytte, så `kiT()`-tekst følger med.
- Test: `node test/v4-check.mjs`.

## Fiks 59 · Språk (norsk / engelsk)
Designordbøkene (`i18n-en*.js`) finnes ikke i repoet – den engelske ordboken er bygget fra tekstene i `src/` og alle
testkortene (≈ 5 000 oppføringer, britisk engelsk, «Tilpass» = «Customize»).
- **Motor** (`src/00-a-i18n.js`, `M.i18n`): norsk er kildespråket. API `window.kiLang()`, `kiSetLang('en'|'no')`
  (localStorage `ki-lang` + hendelsen `ki-lang`), `kiT('Norsk', 'English')` / `kiT('Norsk')`. Valget lagres også per
  HA-bruker i ki-store (`lang`); standard følger `hass.language` (nb/nn/no → norsk, ellers engelsk). Synk mellom faner
  via `storage`, `<html lang="nb|en">`.
- **Oversettelse i DOM:** én MutationObserver per KI-shadow-root (+ `ki-overlay-root`) oversetter tekstnoder og
  `placeholder`/`title`/`aria-label`; originalteksten huskes (WeakMap), så bytte tilbake til norsk gir nøyaktig
  originalen uten omlasting. Oppslag tåler store/små bokstaver, ikoner foran, tegnsetting bak, sammensatte tekster
  (` · `, ` – `, ` / `, `, `, `: `, « og ») og variabler (`§` for tall og navn: «Skjul §», «Lys · § av § på»).
  Dato-ord (ukedager, måneder, i dag/i morgen) oversettes. `data-noi18n` og entitets-ID-er/URL-er/YAML røres ikke.
  Mangler oversettelse → norsk (dev: `MSH.i18n.missing`).
- **Språkvalg:** første steg i onboarding («Språk / Language», gjelder straks), øverste rad i «Tilpass Hjem»
  («Språk · Language») og Norsk/English-segment i Stue-redigering. Funksjons-popupenes navn i strategien oversettes og
  bygges på nytt ved bytte.
- Ordbok: `src/00-a-lang-en-01.js` … `-12.js` (`MSH.i18n.add({...})`). Test: `node test/i18n59-check.mjs`
  (`I18N_MISSING=<fil>` skriver tekster uten oversettelse).

## Fiks 58 · Hurtigpanel (nedtrekk) og Stue-dashbord v2
Designfilene (`Hurtigpanel.dc.html`, `Stue dashboard v2.dc.html`) finnes ikke i repoet – bygget etter prompt-teksten.
- **A · Hurtigpanel** (`src/11-hurtigpanel.js`, `M.hurtig`): nedtrekkspanel på Hjem (`msh-hjem-card`), portalt til
  `ki-overlay-root` og plassert mot dashbordflaten. Bare aktivt i Hjem uten åpen popup, Tilpass-ark eller tastatur; lukkes
  hvis det slutter å være aktivt. Hint-strek øverst (`show_hint`).
  - Åpne-gest: siden helt øverst og i ro i `rest` ms (scroll opp og fortsett samme bevegelse åpner ikke), startsone
    kant/øvre/overalt, ikke fra vannrette karuseller/inputfelt, dy > 10 og loddrett, dødsone, åpner over
    `min(open, panelhøyde − 40)`, forbi panelhøyde + 90 → rett i nivå 2. Touch via touch-events, mus via pointer-events,
    musehjul med terskel og sperre mot etterskli (+160 ms per hjul-event).
  - To nivåer: runde fliser → «Alle lys»-slider, 8 fliser i rutenett og minispiller (dra ned/opp, terskel 0,3 / 0,7; dra
    videre opp > 90 px lukker). Lukk også med scrim, Esc og musehjul.
  - Fliser autokonfigureres (ingen hardkodede ID-er) og kan byttes/ordnes/skjules; skript/scener vises aldri som aktive.
    Gjeste-Wi-Fi på → QR fra UniFi (`image.*qr*`) + «Slå av».
  - Varsler: ringeklokke, hvitevarer, dyr strømtime (+ utsett/lad Tesla), Tesla lader, støvsuger utilgjengelig, søppel i
    morgen og `persistent_notification` (abonnement bare mens panelet er åpent). Sveip > 110 px fjerner (huskes),
    «Fjern alle». Listen får plassen som er igjen på skjermen.
  - Sveip-innstillinger (tune-knappen) i `localStorage['hurtigpanel-cfg']` per enhet, «Tilbakestill».
    Panelconfig (`hurtigpanel:` i Hjem-kortet) i GUI-editoren og via «rediger fliser».
- **B · Stue-dashbord v2** (`src/64-stue.js`, `msh-stue-card`): header (klokke 80 px, vær → #vaer, statuspiller, avatarer,
  prosa med chip-lenker), felles fanelinje (glass + hold og dra, `tab_order` i config, `start_tab`), nattmodus-kort
  (følger `input_boolean`, «Slå av»), scener, Plex nylig lagt til, termostat (bytt, Varme/Auto/Av, 15–28 °C), spiller nå
  med prikker, gardiner/markise som slidere, lys (trykk = av/på, sideveis dra = lysstyrke), hvit dock. Nedtrekkspanelet
  er samme komponent (`variant: 'nettbrett'`, delt/sentrert, skjermens lysstyrke, skjerm av) – gestlogikken finnes ett sted.
  Strategien: `stue: true` gir visningen `/stue` med kortet + de samme popupene.
- **2b · oppdateringer i Stue og Hurtigpanel:**
  - «Tilpass alt» / onboarding → Denne enheten: forhåndsvalget **Stue-tablet** (miniatyr: navbar til venstre, header,
    scener, tre kolonner) lagres i `localStorage['ki-device-preset'] = 'stue'`, slår på visningen `/stue` (ki-store
    `stue.enabled`) og sender enheten dit ved oppstart (én gang per økt).
  - Stue: hvit navbar til venstre (fast, 92 px, mot dashbordflaten; snarveier + `tune` → `#settings`), innholdet i full
    bredde (padding 14/20/40/126). Scener 132 px / r40 med strek øverst.
  - Markise og gardiner som utvidbare kort: hovedslider (snittet, setter alle delene), 0/25/50/75/100 %, gardiner med en
    slider per del (cover-gruppe eller flere gardiner i rommet).
  - Lys: «+ Legg til lys»-velger (stua først, «Tilbakestill»/«Ferdig»), utvalg og rekkefølge i config `lights`.
  - «Tilpass» (dra og slipp) i Hjem-fanen: redigeringsfelt med øye-chips, overlegg per kort, spøkelse som følger pekeren,
    masonry (8 px-rader, row dense, ResizeObserver; ≥1080 → 3 kolonner, ≥700 → 2). Lagres i config `layout`
    (`{ cols, hidden }`, ikke localStorage – config er sannheten). Nedtrekkspanelet er av i redigeringsmodus.
  - Panelet: rAF-batching under dra (`M.rs` / `M.flushRs`), blur bare når panelet ligger åpent og ikke dras, lys-slider
    med valg av mål (alle som er på / Alle lys i stua / område / enkeltlampe – `localStorage` `hurtigpanel-lys` /
    `stue-panel-lys`, standard `light_entity` i panelconfigen), musehjul åpner ikke inne i en container som er scrollet ned.
- Test: `node test/hurtig58-check.mjs` (ekte touch via CDP: alle akseptansekriteriene + 2b).

## Ytelse på Android («tregt og tungt»)
- **Bygg:** `build.mjs` minifiserer hver fil i `src/` for seg med esbuild (mellomrom, kommentarer, syntaks – navnene beholdes,
  target es2022 = ingen senking av syntaks). Hver fil står fortsatt i egen try/catch; banner/versjonssjekk/`KI_MSH_VERSION`
  er uminifisert øverst. `dist/ki-msh.js` 5,1 MB → 3,7 MB (gzip 1,5 → 1,15 MB). `node build.mjs --dev` gir uminifisert
  `dist/ki-msh.dev.js`. esbuild er devDependency (`npm install`).
- **Ytelsesmodus** (`src/00-b-perf.js`, `MSH.perf`): på Android (UA) og svake berøringsenheter (deviceMemory ≤ 2, ikke Apple)
  skrus backdrop-filter av overalt (kort, Tilpass-ark, navbar-portalen og Bubble-popupene: `--custom-popup-filter` → none,
  dvs. bg_blur 0), glassflater får sin «uten blur»-reserve (samme som `@supports not`), og evige animasjoner kjøres én
  runde. `<html data-ki-perf="lite">` + `--ki-perf: lite`; reglene står i `@container style(--ki-perf: lite)`, så av/på
  virker uten omlasting. iPhone/PC: av – nøyaktig samme CSS som før. Valg per enhet: Mer → Tilpass → Enheter (og #settings):
  «Ytelsesmodus · Auto / På / Av» (`localStorage['ki-perf']`).
- **Tegning:** `MSH.all` gjenbruker den sorterte domenelisten (bare entiteter med nytt state-objekt sjekkes på nytt),
  `_changed` teller states én gang per runde, Hjem-låseflisene søker ikke lenger gjennom alle automatiseringer
  (`M.lasLocks`), ringeklokke-søket sorterer ikke alle states ved hver oppdatering, header-søsken (søvn/hjemme) via
  `MSH.all`, og navbaren tegnes ikke på nytt når dashbordflaten bare vokser i høyden.
- Temaets MutationObserver per popup kobles bare til i lys modus.
- Måling + krav: `test/perf-check.mjs` (`npm run perf`, CPU ×6, 390×844, touch; median av 2): tegning ved 20
  effekt-oppdateringer 1458 → 748 ms (TBT 1173 → 457), TBT ved lasting 4270 → 3845 ms (Android 3591), tomgang på Hjem
  (Android) 7 359 → 179 oppgaver / 10 s, blur i åpne popups 19 → 0 elementer (Android).

## Fiks 37 · Servervelger («Bytt sted») med logikk fra family-status-card
- Ny felles hjelper `MSH.servervelger` (`src/06-server.js`; `MSH.server` er Server-kortets): parsing av `servere`
  (streng «Oslo, Strömstad=Strømstad, Toten» eller liste med navn/server/ikon/farge/sti), gjenkjenning (`server_navn`,
  ellers `location_name` med ö→ø/ä→æ), URL `homeassistant://navigate/<sti>?server=<navn>` (navnet kodes bare for & ? # %
  og mellomrom) åpnet med `window.open` (aldri `location.href`), `server_plass` tittel/under/navn, `server_meny_med`,
  gester (trykk i click, hold 500 ms → Tilpass uten handling, dobbelttrykk 320 ms), `greeting_*_action`, og menyen
  (portalt lag over dashbordflaten, 260 px ark med spiss, «Bytt sted», «Du er her», «Tilpass …», Esc, lys/mørk).
- Hjem-headeren bruker den; ingen standardsteder lenger (uten servere: ingen meny, ingen pil). Pila skjules først når
  navnet ikke får plass. Eldre `servers`/`this_server`/`place_name`/`title_actions` leses og skrives om én gang.
- Tilpass header → Steder og GUI-editoren har det nye skjemaet. Test: `test/server37-check.mjs` (+ oppdaterte
  header31/header34/fiks21-flis-sted/header-check).

## Basseng: popupene er slettet
- Strategien lager ingen bassengpopup lenger – verken `#badebasseng` eller `#basseng` (`FUNCTION_POPUPS` og vilkåret i
  `04-strategy.js` er fjernet), og ingen rom-popup for et område som heter «Basseng»/«Pool» (`MSH.ROOM_BLOCK`/`roomBlocked`).
  Navbarens innebygde basseng-knapp (`CAT`/`DEF`/`POPS`) er fjernet, og onboarding foreslår den ikke.
- Gamle/importerte bassengpopups i dashbord-configen droppes av strategien (`MSH.POPUP_DROP.basseng` i `mergePopups`,
  `report.dropped`) i stedet for å tas over (POPUP_ALIAS/SUPERSEDE/MIGRATE/EXTRA for basseng er fjernet). Hash-omdirigeringen
  `#basseng` → `#badebasseng` er fjernet.
- Engangsmigrering av ki-store (`migrations.basseng_fjernet`, logget): alle bassengpopups i `custom_popups`,
  `popup_overrides`/`popups` for basseng/badebasseng/pool/svommebasseng, navbar-knappen «basseng» og lenker til
  bassenghashene i kortconfigene fjernes. Admin: Lovelace-ressursene `ki-basseng-card.js`/`ki-basseng-hero-card.js` slettes.
- `msh-basseng-card` finnes fortsatt og kan legges manuelt i en egen popup (README → Manuelt: Basseng i en egen popup,
  kommentert eksempel nederst i `examples/dashboard.yaml`); alias-elementene `ki-basseng-card`/`ki-basseng-hero-card` står.

## 30.1 / 31.3 – Basseng: én popup · Vær: fast høyde i «Neste timer»
- Basseng: nøyaktig ÉN popup `#badebasseng` (card_id `pop-basseng` beholdes); `#basseng`/`#pool`/`#svommebasseng` er alias
  (`MSH.HASH_ALIAS`, `history.replaceState`). 28.14-tvillingen er fjernet. Engangsmigrering av ki-store (custom_popups,
  popup_overrides, popups, lenker i kortconfigene) med logg; gamle Lovelace-ressurser og service worker-cache ryddes;
  alias-elementer for `ki-basseng-card`/`ki-basseng-hero-card`. Se README → Oppdatering og cache.
- Vær «Neste timer»: kolonnene er 152 px (border-box) i alle tre fanene, faste px-høyder, vindgrafen absolutt nederst –
  ingen høydeendring ved fanebytte (iOS WebKit og Chrome).

## 29 – Innstillinger: brytere fra KI Varslinger + KI Energi
- Ny felles modul `src/06-varsling-kilde.js` (`MSH.finnBrytere`, `KI_VARS_TEKST`, `KI_VARS_IKON`, `kiVarsErMaster`):
  datalogikken fra `ki-varsling-card` flyttet uendret – kilden er entitetsregisteret (`switch`/`input_boolean`, standard
  `ki_notifications` + `ki_energi`, KI Energi bare varslingsbryterne, én hovedbryter per regel). Innstillinger har ingen
  egen kopi lenger.
- Innstillinger (`#settings`): fanene er `faner: [{ key, name, icon, plattform, enheter, ikke_enheter, bare, ekstra }]`
  (én fane = én ki-varsling-card-config). Standard: Sikkerhet (kjente regler) · Hjem (resten) · Strøm (KI Energi).
  `tabs`/`custom_tabs`/`rows.include` leses fortsatt og migreres ved første lagring. Trykk = toggle (optimistisk +
  tilbakerulling), hold 500 ms = more-info, utilgjengelig = dempet «Svarer ikke». Tomt: «Velg integrasjoner».
- Tilpass → Faner: per fane Integrasjoner (alle plattformer med brytere, flest først), Bare disse / Ikke disse med
  «Viser N brytere», Ekstra brytere og Visning – også i «Legg til fane». GUI-editoren: ett ha-form per fane med ekko-vakt.

## 28 – Kamera-navn og Basseng-cache (1.3.0)
- Kamera: eget navn per kamera (`names: { camera.x: Navn }`) i «Tilpass kameraer» og GUI-editoren – brukt på fliser, chips,
  enkeltvisning, hendelser og Frigate. Standardnavn fra enheten → området → navnet uten «High resolution channel»;
  like navn får kanal/modell («Ringeklokke · Pakke»). Ny `padT` (Fra popup-headeren, standard −10) på Direkte/Frigate-raden.
- Basseng: strategien lager `#basseng` og `#badebasseng` med ÉTT `msh-basseng-card`; gamle kort i importerte/overstyrte
  popups migreres (ki-store `popup_overrides` skrives om én gang). Basseng v3 er utgått.
- Versjon 1.3.0. **Etter oppdatering: sett `?v=1.3.0` på ressursen og tøm cachen** (hard omlasting / «Tilbakestill
  frontend-hurtigbuffer» i Companion-appen) – se README → Oppdatering og cache. Konsollen advarer når en gammel kopi kjører.

## 26 – Server v5, Basseng 4a, Varmepumpe, Hjem-header og GitHub-dokumentasjon
- Server (`#server`) bygget om: toppkort alltid synlig, underfaner, Nettverk/Proxmox/Unraid, autokonfig med manuelt valg;
  popupen lages også når bare UniFi Protect finnes.
- Navbar: popup-velgeren kan scrolles; Tesla v3 og Sir Sweeps v3 rettet mot designet, kartet kan panoreres med én finger.
- Vanning: «Hvor gikk vannet» vises alltid. Basseng: ett kort med autokonfigurerte hurtigknapper.
- Innstillinger (`#settings`): «Tilpass Innstillinger» som designet og animert Privatmodus.
- Alle Tilpass-ark dekker navbaren; kiosk-arket har samme design.
- Mellomrom under Bubble-headeren: −10 px i alle popups (`popup_header_gap`, per popup i Tilpass Hjem → Popups);
  `gap-card` med høyde 0 øverst fjernes.
- Gjøremål: rediger og kopier tekst. Rom: «Tilpass rommet»-knappen nederst er av som standard.
- Ny popup: Varmepumpe (`#varmepumpe`, NIBE).
- Hjem-header: «👋 Navn!» + menu-down på én linje, avatarer 80 px side om side (56 px under 420 px, maks 3 + «+N»),
  statusmerker etter sone/tilstand; trykk = hurtigark, langt trykk = person-popup.
- Vær: to stiler å velge mellom, og Vær-scenen i Bubble Card.
- README med ikon og skjermbilder, `hacs.json`, `info.md` og denne endringsloggen.

## 25 – Vanning ett kort, Søppel og Innstillinger
- Vanning tegner toppkortet selv (ett kort). Ny Søppel-popup (`#soppel`, avfallsfraksjoner og varsler).
- Ny Innstillinger-popup (natt-/privatmodus, automasjoner, varsler og strøm). Sikkerhet rettet.

## 24 – Server v4, Tesla og Sir Sweeps
- Homelab-popupen (`#server`: UniFi, Proxmox VE, Unraid), Tesla (`#tesla`) og støvsugeren Sir Sweeps (`#rolf`).
- Liquid Glass-linsen får målene til den aktive fanen.

## 23 – Person-hurtigark, ledig flate og Kalender
- Person-hurtigarket i `ki-overlay-root` (avataren alltid synlig). Ledig flate rundt navbaren (`--ki-nav-occ-*`).
- Kart i fullskjerm, felles ikonfaner og ny Kalender-popup (`#kalender`).

## 22 – Kiosk, media og personhandlinger
- Kiosk-modus per enhet, spoling i mini-spilleren, handlinger på personbildene (trykk/dobbelttrykk/hold).

## 21 – Energi og ark
- Energi-popup (`#energi`) fra HAs Energi-oppsett. «Tilpass rom»-arket med søk i flyten.

## 20 – Kart, ark-design og status
- Kart-popup, nytt ark-design, glass-animasjonen avbrytes trygt, status og soner i headeren.

## 19 – Ringeklokke og header-profiler
- Ringeklokke-popup (UniFi Protect), header-profiler per bruker × enhet, trykk-feedback uten tap-highlight.

## 18 – Fold-oppsett og haptic per enhet
- Fold/iPad/PC-oppsett i én kolonne, haptic kan slås av per enhet, navbarens avstand per enhet.

## 17 – Hilsen-header og Liquid Glass
- «Hilsen»/«Sted» i headeren, Liquid Glass-navbar, Klima med blokker og mellomrom.

## 16 – Dørlås, maler og hui-card
- Dørlås-popup (`#dorlas`), button-card-/decluttering-maler, kompatibel med HAs `hui-card`.

## 15 – Robust rendering og egne popups
- Vernet rendering, utkast i Tilpass-arkene, egne og importerte popups i Tilpass Hjem.

## 1–14 – Grunnlaget
- Kortene, strategien `custom:ki-dashboard`, Tilpass-arkene, ki-store og popup-malene A og B.
