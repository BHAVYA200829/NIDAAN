# NIDAAN — AI + IoT health triage

A working, deployable web application for the **AI / IoT in Healthcare** track.

Three things in one page:

1. **Symptom scanner** — reads a photo (or a live camera frame) on-device, extracts 11 colour and
   texture features, and ranks 14 visible-symptom conditions with self-care, a doctor-guided
   prescription pathway, red flags and sources.
2. **Health assistant** — retrieval + rules over 23 curated health topics. Fixed answers, so it
   cannot invent a fact or a dose. It lives in a floating panel: the **Ask** button at the bottom
   right of every screen (also opened by the *Assistant* nav link, the hero button, and the
   "Ask the assistant about this" button on any scan finding). `Esc` closes it.
3. **Live vitals** — three interchangeable sources feeding the same triage score:
   * **Web Bluetooth** — real heart-rate bands, oximeters, thermometers and BP monitors,
   * **HTTP ingest** — an ESP32 (or any node) POSTs JSON to `/api/vitals`,
   * **Simulation** — a built-in stream with an injectable anomaly, for demos.

Everything is plain HTML, CSS and JavaScript. No framework, no build step, no npm dependencies.

The whole interface, the assistant and the scanner findings switch between **English, हिंदी, मराठी,
தமிழ் and বাংলা** from the picker in the top bar — see [Languages](#languages).

---

## Quick start

> **On Windows with VS Code?** Follow [`SETUP.md`](SETUP.md) — every click, the PATH
> gotcha, the firewall rule and a demo-day checklist. The steps below are the short version.

```bash
cd nidaan
node server.js
# open http://localhost:8080
```

Node 18 or newer. There is nothing to install.

Port and bind address:

```bash
PORT=3000 node server.js
HOST=127.0.0.1 node server.js     # localhost only
```

Static-only mode (no `/api` endpoints, page still works):

```bash
python3 -m http.server 8080 --directory public
# or: npm run static
```

---

## Project structure

```
nidaan/
├── server.js                    zero-dependency Node static + API server
├── package.json                 scripts, engines (no dependencies)
├── README.md
├── SETUP.md                     Windows + VS Code, step by step
├── .gitignore
├── .vscode/                     F5 launch config for VS Code
├── firmware/
│   └── esp32_vitals.ino         ESP32 node: MAX30102 + MLX90614 → POST /api/vitals
└── public/
    ├── index.html               all markup
    ├── manifest.webmanifest     installable PWA metadata
    └── assets/
        ├── icon.svg
        ├── css/style.css        palette, layout, components, device styles
        └── js/
            ├── data.js          conditions + assistant knowledge base (edit here)
            ├── i18n.js          5 languages: UI strings, condition text, assistant answers
            ├── bg.js            animated background + hero monitor strip
            └── app.js           scanner, assistant, vitals, Bluetooth, HTTP ingest
```

`data.js` is the only file you need to touch to add a condition or an assistant topic — it is pure
data and is loaded before the app.

---

## Languages

Five languages, switchable from the picker in the top bar. The choice is remembered in `localStorage`
and `<html lang>` is updated for screen readers and browser translation.

| Language | Code | Interface | Assistant | Scanner findings |
| --- | --- | --- | --- | --- |
| English | `en` | full | 23 topics | full |
| हिंदी | `hi` | full | 6 core topics | name, tag, summary |
| मराठी | `mr` | full | 6 core topics | name, tag, summary |
| தமிழ் | `ta` | full | 6 core topics | name, tag, summary |
| বাংলা | `bn` | full | 6 core topics | name, tag, summary |

**What "core topics" means.** The six questions the suggestion chips lead to are fully translated:
fever, cough/cold, urinary symptoms, blood pressure, "what does my scan mean", and skin/rash. The
other seventeen topics fall back to the English answer with a visible note in your language. That is
deliberate — a half-translated medical answer is worse than a clearly-labelled English one.

**Scanner findings.** Condition name, pattern tag and the "what it may indicate" line are translated
for all 529 conditions, across 18 visual families. The detailed care steps, prescription pathway and red-flag lists stay in
English, with a note on the card saying so. Clinical wording is the last thing you want auto-translated.

**Typed questions work in any of the five languages.** A small alias table in `app.js` maps local
symptom words (बुखार, ताप, காய்ச்சல், জ্বর …) onto the English keywords the knowledge base is indexed
by, so "बुखार 3 दिन से" finds the fever answer.

### Adding or extending a language

1. `public/assets/js/i18n.js` — copy the `en` block, translate the values, add an entry to `langs`.
2. Same file, `conds` — add the 14 condition summaries for the new code.
3. Same file, `kb` — add answers keyed by the index of the entry in `data.js`.
4. `public/assets/js/app.js` — add keyword aliases to `ALIAS` so typed questions match.

Anything you leave out falls back to English automatically; nothing breaks.

---

## Body check

Below the four vitals cards there is a **Body check** panel. It reads the current heart rate, SpO₂,
temperature and blood pressure, grades each one, then combines them and returns a plain-language
verdict: **stable**, **keep an eye**, **see a doctor**, or **get help now** — with the reasons and two
to four next steps.

Thresholds are ordinary adult resting ranges, deliberately conservative:

| Reading | Watch | See a doctor | Urgent |
| --- | --- | --- | --- |
| Pulse | > 100 or < 60 | > 110 or < 55 | > 130 or < 45 |
| SpO₂ | 94–95 | 90–93 | < 90 |
| Temperature | 37.6–38.0 °C | ≥ 38.5 °C, or < 35 °C | ≥ 39.5 °C |
| Blood pressure | ≥ 140/90 | ≥ 160/100, or < 90/60 | ≥ 180/120 |

Combinations escalate faster than single numbers, because they mean more: low oxygen with a fast
pulse, fever with a fast pulse, a fast pulse with low blood pressure (possible shock), very high
pressure with a fast pulse, and fever with low oxygen all push the verdict up one or two levels.

It updates as the stream moves, and the **Simulate anomaly** button is the quickest way to see it
work: the four readings climb over about eight seconds and the panel goes from *stable* to *get help
now*, naming the reason.

This is a reading of four numbers, not a diagnosis. It knows nothing about symptoms, medication,
pregnancy, age or fitness, and it says so under the panel.

## HTTP API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | service status, uptime, packets received |
| `GET` | `/api/vitals` | last accepted packet + `seq` + `ageSec` |
| `POST` | `/api/vitals` | ingest a packet from a device |
| `GET` | `/api/conditions` | condition names parsed from `data.js` |

Ingest example:

```bash
curl -X POST http://localhost:8080/api/vitals \
  -H 'Content-Type: application/json' \
  -d '{"device":"esp32-ward-1","hr":82,"spo2":97,"temp":36.8,"sys":122,"dia":78}'
```

Validation: `hr` 20–260, `spo2` 50–100, `temp` 25–45, `sys` 50–260, `dia` 30–160. At least one field
must be valid or the server returns `422`. Bodies are capped at 16 KB and CORS is open on `/api/*`,
so a device on the LAN can post without extra configuration.

To see packets in the UI: open the page → **IoT vitals** → **Enable hardware mode**. The page polls
`/api/vitals` every 2 seconds; the source badge on each metric switches to `http`.

---

## Bluetooth

Press **Connect via Bluetooth** in the IoT vitals section. The browser's own device picker opens —
nothing is scanned silently, and the page never writes to the device.

Supported services (Bluetooth SIG assigned numbers):

| Service | UUID | Characteristic parsed |
| --- | --- | --- |
| Heart Rate | `0x180D` | `0x2A37` Heart Rate Measurement |
| Health Thermometer | `0x1809` | `0x2A1C` Temperature Measurement |
| Pulse Oximeter | `0x1822` | `0x2A5E` PLX Spot-check, `0x2A5F` Continuous |
| Blood Pressure | `0x1810` | `0x2A35` Blood Pressure Measurement |
| Battery | `0x180F` | `0x2A19` Battery Level |
| Device Information | `0x180A` | manufacturer / model |

Floating-point fields are decoded with the IEEE-11073 16-bit SFLOAT format the spec requires.

### QR codes — what they can and cannot do

Two buttons in the Bluetooth card:

* **Show QR** — renders a QR of this page's URL with `?connect=1`. Scan it with a phone camera and the
  app opens already scrolled to the vitals panel with the device picker one tap away.
* **Scan QR** — opens the camera and reads a QR that carries a device name, either as a link
  (`https://…/?name=Fire-Boltt`) or as plain text. The name becomes a filter on the Bluetooth picker.

**A QR cannot pair a Bluetooth device.** There is no standard that puts a BLE pairing key in a QR code,
and browsers require a real tap before they will open the device picker — a page opened by scanning a
code has not been touched yet. The QR moves a *link* or a *name*, never a radio connection. Anything
that claims otherwise is opening a vendor app, not a browser session.

### Diagnosing a watch that will not connect

Press **Diagnose my watch**. It opens the picker without the service filter, so every nearby device
appears, then reports exactly what the device exposes: which standard services exist, their
characteristics and properties, and a one-line verdict.

Three things stop a consumer watch from working, in order of frequency:

1. **It is already connected to its own phone app.** A connected device stops advertising, so it never
   appears in the picker. Close the vendor app, turn off the phone's Bluetooth, or forget the device in
   the phone's Bluetooth settings, then retry from the laptop.
2. **It exposes no standard health service.** Most budget bands (Fire-Boltt, Noise, boAt, Amazfit) use a
   proprietary, often authenticated service. The diagnosis will print `absent 0x180D heart rate` and a
   verdict saying the watch talks only to its own app. No web page can change that.
3. **The browser or the origin is wrong.** Chrome or Edge only, and the page must be on HTTPS or
   `localhost`.

If the verdict is "no standard health service", the reliable alternatives are a BLE chest strap
(Polar H10, Coospo, Magene — these expose `0x180D` natively) or the ESP32 node in `firmware/`.

**Browser reality check**

* Chrome and Edge only (desktop and Android). Safari, Firefox and all iOS browsers have no Web
  Bluetooth — there the panel says so and the simulation plus HTTP path still work.
* The page must be on **HTTPS** or **`http://localhost`**. Plain `http://192.168.x.x` will hide
  `navigator.bluetooth` — that is a browser security rule, not a bug here.
* Put the device in pairing mode first. If pairing fails, unpair it in the OS Bluetooth settings and
  retry.
* Metrics the device does not send keep coming from simulation, and each card shows its own source
  badge (`sim`, `ble`, `http`), so a hybrid setup is visible rather than guessed.

---

## Deploying

Any host that runs Node:

```bash
# Render / Railway / Fly / a VPS
PORT=8080 node server.js
```

Behind nginx (needed for Bluetooth in production, because of HTTPS):

```nginx
server {
  listen 443 ssl;
  server_name nidaan.example.com;
  # ssl_certificate ... ; ssl_certificate_key ... ;

  location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

Static-only hosts (Netlify, Vercel, GitHub Pages, S3) can serve `public/` as-is: the scanner,
assistant and Bluetooth keep working, but `/api/vitals` does not exist, so hardware mode reports
"no server".

For the ESP32 to reach the server over plain HTTP on a LAN, the server must bind `0.0.0.0` (default)
and the phone/PC must be on the same network.

---

## Firmware

`firmware/esp32_vitals.ino` reads a MAX30102 (HR, SpO2) and an MLX90614 (skin temperature) over I2C
and posts a JSON packet every 2 seconds. Set `WIFI_SSID`, `WIFI_PASS` and `SERVER_HOST`, install the
two libraries named in the file header, then flash. Blood pressure is not measured by that hardware,
so the field is simply omitted — the UI keeps the simulated value for it.

The SpO2 calculation in the sketch is a crude ratio-of-ratios placeholder, clearly marked as such.
Do not treat it as a medical measurement.

---

## Honest limits

* The scanner is a **rule ensemble over hand-crafted image features**, not a trained clinical
  classifier. It has not been validated on patients and cannot rule anything out. The model card
  section on the page says this, in the product itself.
* Colour thresholds are the weak point: the same redness reads differently across skin tones,
  lighting and camera white balance. A real system must be trained and evaluated across Fitzpatrick
  I–VI before it is shown to anyone as a screening aid.
* The assistant answers from a fixed knowledge base. It will say "I do not have a vetted answer"
  rather than improvise.
* No CDSCO / CE / FDA clearance. Not a medical device. Educational and demo use only.
* Images are never uploaded. Analysis happens in the browser tab and nothing is persisted — there is
  no database in this project at all.

Emergency numbers used in the UI are Indian: **108** ambulance, **112** unified, **14416**
Tele-MANAS mental-health support.

---

## Licence

MIT. Content summarised from NHS, MedlinePlus and WHO public pages; links are shown per condition.
