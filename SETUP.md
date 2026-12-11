# Setup on Windows with VS Code

Step-by-step for a Windows laptop, using Visual Studio Code. Allow about 10 minutes the first time;
about 30 seconds every time after.

**There is nothing to `npm install`.** The project has zero dependencies. You need Node.js and a
browser, and that is the whole list.

---

## 0. What you need

| Thing | Why | Where |
| --- | --- | --- |
| Node.js 18 or newer (LTS) | runs `server.js` | https://nodejs.org |
| VS Code | editor + integrated terminal | https://code.visualstudio.com |
| Chrome or Edge | the only browsers with Web Bluetooth | already installed |
| The zip | `NIDAAN_website.zip` | the file you downloaded |

You do **not** need: Python, XAMPP, WAMP, IIS, npm packages, a database, Docker, or an internet
connection (only the web fonts come from a CDN, and the page works without them).

---

## 1. Install Node.js

1. Open https://nodejs.org and click the **LTS** button (currently 20.x or 22.x).
2. Run the downloaded `.msi`.
3. On the *Custom Setup* screen leave the default, and make sure **"Add to PATH"** is selected.
4. You do **not** need the "Tools for Native Modules" checkbox — skip it.
5. Finish the installer.

**Verify.** Press `Win + R`, type `cmd`, Enter, then:

```bat
node -v
npm -v
```

You should see something like `v20.20.2` and `10.8.2`. If you see *"'node' is not recognized"*,
the PATH was not updated — reboot, or reinstall and tick "Add to PATH" this time.

> If VS Code was already open, **close it completely and reopen it**. Its terminal keeps the old
> PATH from before the install, and that is the single most common cause of "node not found" here.

---

## 2. Unzip and open the project in VS Code

1. Right-click `NIDAAN_website.zip` → **Extract All…** → choose a short path such as
   `C:\Users\<you>\projects`. Avoid OneDrive-synced folders (sync can lock files mid-run).
2. You now have `C:\Users\<you>\projects\nidaan\`.
3. In VS Code: **File → Open Folder…** → select that `nidaan` folder → **Select Folder**.
4. Trust the workspace if it asks ("Yes, I trust the authors").
5. The Explorer panel on the left must show exactly this:

```
nidaan
├── firmware
├── public
│   ├── assets
│   ├── index.html
│   └── manifest.webmanifest
├── server.js
├── package.json
└── README.md
```

If you instead see a single folder named `nidaan` inside the Explorer, you opened one level too
high. Open the inner folder.

---

## 3. Open the terminal in the right folder

In VS Code press **`` Ctrl + ` ``** (backtick), or **Terminal → New Terminal**.

Check the prompt — it must end in `\nidaan>`:

```
PS C:\Users\you\projects\nidaan>
```

If it does not, run:

```powershell
cd C:\Users\you\projects\nidaan
```

---

## 4. Start the server

```powershell
node server.js
```

or, identically:

```powershell
npm start
```

Expected output:

```
[12:34:56] NIDAAN v1.0.0 listening on http://0.0.0.0:8080
[12:34:56] static root: C:\Users\you\projects\nidaan\public
[12:34:56] API: GET /api/health · GET|POST /api/vitals · GET /api/conditions
```

Leave this terminal running. Every request is logged here, which is how you confirm the browser and
any ESP32 are actually reaching the server.

**To stop it:** click in the terminal and press `Ctrl + C`.

---

## 5. Open the site

In Chrome or Edge, go to:

```
http://localhost:8080
```

Do **not** double-click `public/index.html`. Opened as a file, the page loses its API, and Bluetooth
is blocked. It must be served.

Three-click check that everything is alive:

1. Symptom scanner → **Load sample** → **Run scan** → findings appear on the right.
2. Health assistant → type *"fever 39 for 3 days"* → a sourced answer comes back.
3. IoT vitals → **Connect device** → the four cards start streaming.

---

## 6. Start it with F5 instead (optional)

The project ships a VS Code launch config, so you can run and debug with one key:

1. Open the **Run and Debug** panel (`Ctrl + Shift + D`).
2. Pick **"Run NIDAAN server"** at the top.
3. Press **F5**.

The server starts in the integrated terminal, and you can set breakpoints in `server.js` or in the
browser DevTools for the front-end code.

---

## 7. Change the port

If 8080 is already taken you will see `Error: listen EADDRINUSE :::8080`.

**PowerShell** (default in VS Code):

```powershell
$env:PORT=3000; node server.js
```

**Command Prompt:**

```bat
set PORT=3000 && node server.js
```

Then open `http://localhost:3000`. To accept connections only from this laptop, add
`$env:HOST="127.0.0.1"` before starting.

To free port 8080 instead:

```powershell
netstat -ano | findstr :8080
taskkill /PID <the-pid-from-the-last-column> /F
```

---

## 8. Bluetooth on Windows

`http://localhost` counts as a secure context, so Web Bluetooth works with no certificate, no tunnel
and no setup — but only in **Chrome or Edge**, and only if your laptop actually has Bluetooth
(Settings → Bluetooth & devices → toggle On).

1. Put the band / oximeter / thermometer / BP monitor into pairing mode.
2. In the site: **IoT vitals → Connect via Bluetooth**.
3. A browser popup lists nearby devices — pick yours.
4. Each metric card's badge changes from `sim` to `ble` when real data arrives.

Notes:

* Windows may first pair the device at the OS level. If the browser popup stays empty, open
  Settings → Bluetooth, remove the device, and retry.
* The page never writes to the device — it only subscribes to notifications.
* **Testing on your phone:** `http://<laptop-ip>:8080` will *not* allow Bluetooth, because it is not
  a secure origin. Use a tunnel that gives HTTPS:

  ```powershell
  npx localtunnel --port 8080
  ```

  and open the printed `https://…` link in Chrome on the phone. (This is the one command in this
  guide that downloads anything — it fetches `localtunnel` on demand.)

---

## 9. ESP32 node (optional, works without Bluetooth)

1. Find your laptop's LAN IP:

   ```powershell
   ipconfig
   ```

   Look under your Wi-Fi adapter for **IPv4 Address**, e.g. `192.168.1.10`.

2. In `firmware/esp32_vitals.ino` set:

   ```cpp
   const char* WIFI_SSID   = "YOUR_WIFI";
   const char* WIFI_PASS   = "YOUR_PASSWORD";
   const char* SERVER_HOST = "http://192.168.1.10:8080";
   ```

3. Allow inbound port 8080 on the **private** network (run PowerShell as Administrator):

   ```powershell
   New-NetFirewallRule -DisplayName "NIDAAN 8080" -Direction Inbound -LocalPort 8080 -Protocol TCP -Action Allow -Profile Private
   ```

4. Flash the board, keep `node server.js` running, and watch the terminal log each packet:

   ```
   [12:40:02] vitals esp32-ward-1 {"device":"esp32-ward-1","hr":84,"spo2":97,"temp":36.71,...}
   ```

5. In the site: **IoT vitals → Enable hardware mode**. Badges switch to `http`.

Both laptop and ESP32 must be on the same Wi-Fi network.

---

## 10. Test the API by hand (optional)

With the server running, in a second terminal:

```powershell
curl.exe http://localhost:8080/api/health

curl.exe -X POST http://localhost:8080/api/vitals -H "Content-Type: application/json" -d "{\"device\":\"test\",\"hr\":88,\"spo2\":96,\"temp\":37.1}"

curl.exe http://localhost:8080/api/vitals
```

In PowerShell, `curl` is an alias for `Invoke-WebRequest`, so use **`curl.exe`** with the quotes
exactly as above, or just open `http://localhost:8080/api/health` in the browser.

---

## 11. Troubleshooting

| What you see | What it means | Fix |
| --- | --- | --- |
| `'node' is not recognized…` | VS Code's terminal has the pre-install PATH | Close VS Code fully, reopen it |
| `Error: listen EADDRINUSE :::8080` | port busy | see step 7 |
| `Cannot find module '…\server.js'` | terminal is in the wrong folder | `cd` to the folder that contains `server.js` |
| Page loads but is unstyled | `public/assets/css/style.css` missing from the unzip | re-extract the zip, keep the folder structure |
| Blank page | JS error | F12 → Console; hard refresh `Ctrl + Shift + R` |
| Fonts look like Times New Roman | Google Fonts blocked | cosmetic only, everything still works |
| *Use camera* does nothing | permission denied, or not on localhost | allow the prompt; serve from `localhost`, not a file |
| *Connect via Bluetooth* is greyed | not Chrome/Edge, no Bluetooth radio, or insecure origin | see step 8 |
| Hardware mode says "no server" | you opened the file directly, or ran `python -m http.server` | run `node server.js` |
| ESP32 logs `POST failed: connection refused` | firewall, wrong IP, or different Wi-Fi | step 9 |

---

## 12. Demo-day checklist

- [ ] `node -v` prints 18+
- [ ] VS Code opened **on** the `nidaan` folder (server.js visible in Explorer)
- [ ] `node server.js` running, log line shows `listening on … :8080`
- [ ] `http://localhost:8080` loads in **Chrome**
- [ ] *Load sample* → *Run scan* produces findings (works with no camera and no internet)
- [ ] Assistant answers a typed symptom
- [ ] *Connect device* streams the four vitals
- [ ] If using real hardware: Bluetooth paired, or ESP32 packets visible in the terminal log
- [ ] A backup: the same site deployed on a free HTTPS host, in case the venue Wi-Fi blocks pairing

---

Emergency numbers used in the UI are Indian: **108** ambulance, **112** unified emergency,
**14416** Tele-MANAS mental-health support.

This build is for education and demos. It is not a medical device and has no CDSCO/CE/FDA clearance.
