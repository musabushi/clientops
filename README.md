# ClientOps

Ett IT-supportverktyg för att övervaka och administrera en Windows-datorpark: hälsa, IP-adresser, diskutrymme, fjärrkörning av PowerShell-skript och Active Directory.

Byggt med **React 19 + Vite** i frontend och **Node.js + TypeScript (Express 5)** i backend. Allt körs lokalt på en Windows-maskin och autentiserar mot klienterna med **det Windows-konto som processen körs under** – inga lösenord lagras.

---

## Snabbstart

```powershell
npm install
npm run dev
```

Öppna sedan <http://localhost:5173>.

| Tjänst | Adress |
| --- | --- |
| Webbgränssnitt | <http://localhost:5173> |
| API | <http://localhost:5177/api> |

Första starten skapar `server/data/db.json` med demodata (17 datorer, 9 skript, loggposter). Filen är lokal och git-ignoreras.

### Produktion

```powershell
npm run build
npm start
```

Servern serverar då den byggda frontend-appen från `web/dist` på <http://localhost:5177>.

### Drift på en server

Se [DEPLOY.md](DEPLOY.md) för flytt till en annan dator, automatisk start som schemalagd uppgift, brandväggsregler och krav för live-läge. Kort version:

```powershell
npm ci
npm run build
.\scripts\install-clientops-task.ps1 -Port 5177
```

### Miljövariabler

| Variabel | Beskrivning |
| --- | --- |
| `PORT` | API-port (standard `5177`). |
| `CLIENTOPS_ACTOR` | Namn som visas i revisionsloggen. Standard: `USERNAME`. |
| `CLIENTOPS_SHELL` | Tvinga en specifik PowerShell-host, t.ex. `pwsh` eller `powershell.exe`. |

---

## Funktioner

### Översikt
- KPI:er för online-status, aktiva larm, diskanvändning och patchstatus
- Belastningskurvor för CPU, RAM och disk över tid
- Topplista över fulla volymer, larmlista, platsöversikt och senaste aktivitet
- Uppdateras automatiskt var 20:e sekund

### Datorer
- Inventarium med status, roll, plats, IP, OS, CPU/RAM/disk-mätare och uptime
- Filter på roll, status och fritext (namn, IP, plats, avdelning)
- Detaljpanel per dator: larm, diskar, nätverk, tjänster, processer, uppdateringar, Defender, BitLocker och AD-grupper
- Lägg till dator manuellt eller upptäck datorobjekt från Active Directory
- Starta skript direkt mot en dator

### Skript
- Bibliotek med inbyggda och egna skript (sparas i `db.json`)
- Välj en eller flera måldatorer
- Redigera PowerShell-kod i webbläsaren och kör via WinRM
- **Live-konsol** över Server-Sent Events med tidsstämplar per rad
- Avbryt pågående körning
- Destruktiva kommandon kräver extra bekräftelse (kan stängas av i inställningarna)
- Timeout per körning

### Active Directory
- Flikar för användare, grupper, datorobjekt och organisationsenheter
- Sökning i katalogen
- Gruppdetalj med medlemslista
- Lägg till/ta bort gruppmedlemmar direkt i gränssnittet
- Tydlig banner när AD-modulen eller domänen saknas

### Logg
- Revisionslogg för varje åtgärd: skriptkörning, datorändring, gruppändring och inställningsändring
- Filtrering på fritext, åtgärd och resultat
- Exportera urvalet till CSV (semikolon, Excel-vänligt)

### Inställningar
- Växla mellan **demo** och **live**
- Företagsnamn, domän och uppdateringsintervall
- Tröskelvärden för disk- och RAM-larm
- Timeout för skript
- Read-only-läge som blockerar alla skrivande operationer
- Systeminformation: användare, PowerShell-version, RSAT-status, domänmedlemskap

---

## Demo och live

Läget styrs av `settings.mode` och kan ändras i **Inställningar**.

### Demo (standard)
All data genereras deterministiskt i `server/src/providers/hosts-demo.ts` och `server/src/ad/demo.ts`. Inga externa anrop görs – perfekt för att utforska gränssnittet, visa kunder eller köra utbildning.

Skriptkörningar simuleras med realistisk utdata i `server/src/services/demo-output.ts`.

### Live
När läget är `live`:

- **Inventering** sker via `Invoke-Command` över WinRM (`server/src/providers/hosts-live.ts`). En enda PowerShell-session per dator hämtar OS, CPU, RAM, diskar, nätverk, tjänster, processer, hotfixar, Defender och BitLocker.
- **Skript** base64-kodas och körs på måldatorn via `Invoke-Command` (`server/src/services/runner.ts`).
- **Active Directory** läses med RSAT-modulen (`server/src/ad/live.ts`).
- Datorer som inte svarar visas som offline med senast känd information.

Misslyckade live-anrop faller tillbaka på en offline-snapshot i stället för att krascha vyn.

---

## Krav för live-läge

1. **Kör från en domänansluten Windows-server.** Verktyget använder Windows-identiteten och Kerberos/NTLM – det går inte att köra mot en domän från en WG-dator utan credentials.
2. **WinRM aktiverat på klienterna:**
   ```powershell
   Enable-PSRemoting -Force
   ```
3. **Brandvägg:** TCP 5985 (HTTP) eller 5986 (HTTPS) öppen mellan servern och klienterna.
4. **Behörigheter:** tjänstekontot ska vara medlem i `Remote Management Users` eller lokal administratör på måldatorerna. Vissa kollektionsjobb (Defender, BitLocker, hotfixar) kräver förhöjd behörighet.
5. **RSAT för AD-delen:**
   ```powershell
   Add-WindowsCapability -Online -Name Rsat.ActiveDirectory.DS-LDS.Tools~~~~0.0.1.0
   ```
6. **Verifiera:**
   ```powershell
   Test-WSMan -ComputerName WS-1001
   Get-Module -ListAvailable ActiveDirectory
   ```

> **Notera:** på en arbetsgruppsdator (WORKGROUP) utan RSAT fungerar demo-läget fullt ut, men live-läget kan inte läsa AD. Verktyget visar då en förklarande banner i stället för att faila tyst.

### TrustedHosts (endast arbetsgrupp)
Om måldatorerna inte är domänanslutna krävs dessutom:

```powershell
Set-Item WSMan:\localhost\Client\TrustedHosts -Value '*' -Force
```

Använd helst HTTPS eller explicita värdnamn i stället för `*` i produktion.

---

## Säkerhet

- **Inga lösenord lagras.** Autentisering sker med processens Windows-identitet. Kör tjänsten under ett dedikerat servicekonto med minsta möjliga behörighet.
- **Read-only-läge** blockerar skriptkörning (HTTP 403) och AD-ändringar. Slå på det när verktyget bara ska användas för översikt.
- **Bekräftelse på destruktiva kommandon.** Servern matchar kända mönster (`Restart-Computer`, `Remove-Item`, `Format-Volume`, …) och svarar `409` med en lista över träffar tills användaren bekräftar.
- **Timeout** per skriptkörning samt maximal skriptstorlek (20 000 tecken) och max 25 mål per körning.
- **Revisionslogg** skriver varje körning och ändring med användare, mål, resultat och varaktighet. Loggen behåller de senaste 800 posterna.
- **Ingen inbyggd autentisering av webbgränssnittet.** Publicera inte porten mot internet. Kör bakom en reverse proxy med autentisering, eller begränsa åtkomst till det interna nätet.
- CORS är öppet i utvecklingssyfte. Stäng av eller begränsa det före drift.

---

## Arkitektur

```
Standardprojekt/
├─ package.json            # npm workspaces + dev/build-skript
├─ DEPLOY.md               # driftsättning, brandvägg, schemalagd uppgift
├─ scripts/
│  ├─ start-clientops.ps1          # startar produktionsbygget med logg
│  └─ install-clientops-task.ps1   # registrerar schemalagd uppgift
├─ server/
│  ├─ src/
│  │  ├─ index.ts          # Express-app, mountning av routes, SPA-fallback
│  │  ├─ types.ts          # Alla delade typer
│  │  ├─ routes/           # system, settings, dashboard, hosts, scripts, jobs, ad, audit
│  │  ├─ services/         # monitoring, runner, demo-output
│  │  ├─ providers/        # hosts-demo, hosts-live, väljare
│  │  ├─ ad/               # demo- och live-implementation av AD
│  │  ├─ lib/              # store, seed, health, powershell, jobs, audit, system
│  │  └─ data/             # statisk demokatalog
│  └─ data/db.json         # lokal persistens (skapas automatiskt)
└─ web/
   └─ src/
      ├─ App.tsx           # hash-routing, sidopanel, global sökning
      ├─ pages/            # Dashboard, Hosts, HostDetail, Scripts, ActiveDirectory, AuditLog, SettingsPage
      ├─ components/       # ui, Icon, Charts, Toast
      ├─ hooks/useApi.ts   # polling + SSE
      └─ styles.css        # designsystem, mörkt "ops"-tema
```

### Dataflöde

1. `GET /api/dashboard` och `GET /api/hosts` hämtar snapshots via providern (demo eller live).
2. Varje snapshot berikas med `applyHealth()` som räknar fram larm, status och hälsopoäng utifrån inställningarna.
3. `POST /api/jobs/run` skapar ett jobb per dator och startar körningen asynkront.
4. Frontend ansluter till `GET /api/jobs/:id/stream` (SSE) och får `line`-händelser medan jobbet körs, sedan `status` och `end`.
5. Alla skrivande operationer loggas via `audit()`.

### Persistens

`server/data/db.json` skrivs atomiskt (temp-fil + rename) med 250 ms debounce. Filen innehåller inventarium, skript, logg och inställningar. Radera den för att återställa till demodata.

---

## API

| Metod | Väg | Beskrivning |
| --- | --- | --- |
| `GET` | `/api/system` | Systeminformation och miljöfakta |
| `GET`/`PUT` | `/api/settings` | Läs/uppdatera inställningar |
| `GET` | `/api/dashboard` | KPI:er, larm, diskar, trender |
| `GET` | `/api/hosts` | Alla datorer som sammanfattningar |
| `POST` | `/api/hosts` | Lägg till dator manuellt |
| `POST` | `/api/hosts/discover` | Upptäck datorer från AD |
| `GET` | `/api/hosts/:id` | Fullständig snapshot för en dator |
| `POST` | `/api/hosts/:id/refresh` | Tvinga ny insamling |
| `PATCH` | `/api/hosts/:id` | Uppdatera metadata |
| `DELETE` | `/api/hosts/:id` | Ta bort från inventariet |
| `GET`/`POST` | `/api/scripts` | Lista/spara skript |
| `DELETE` | `/api/scripts/:id` | Ta bort eget skript |
| `GET` | `/api/jobs` | Senaste körningarna |
| `POST` | `/api/jobs/run` | Starta körning (409 vid bekräftelsebehov) |
| `GET` | `/api/jobs/:id` | En körning med alla rader |
| `GET` | `/api/jobs/:id/stream` | SSE-ström |
| `POST` | `/api/jobs/:id/cancel` | Avbryt körning |
| `GET` | `/api/ad/overview` | Sammanställning av katalogen |
| `GET` | `/api/ad/users` · `/groups` · `/computers` · `/ous` | Katalogläskning (`?q=`) |
| `GET` | `/api/ad/groups/:sam` | Grupp med medlemmar |
| `POST` | `/api/ad/groups/:sam/members` | `{ member, action: 'add' \| 'remove' }` |
| `GET` | `/api/audit` | Logg (`?q=`, `?result=`, `?action=`, `?limit=`) |

---

## Felsökning

| Symptom | Åtgärd |
| --- | --- |
| Alla datorer visas offline i live-läge | Kör `Test-WSMan -ComputerName <dator>` från servern. Kontrollera brandvägg och att tjänstekontot har åtkomst. |
| `WinRM cannot complete the operation (0x80338012)` | WinRM är avstängt på målet, eller så blockerar brandväggen. Kör `Enable-PSRemoting -Force` på klienten. |
| AD-fliken visar banner om saknad modul | Installera RSAT (`Rsat.ActiveDirectory.DS-LDS.Tools`) och starta om API:t. |
| AD-fliken visar "Datorn är inte domänansluten" | Verktyget måste köras från en server i domänen. |
| `Access is denied` vid skriptkörning | Tjänstekontot saknar rättigheter på målet. Lägg till i `Remote Management Users` eller lokal admin. |
| Ändringar försvinner | Kontrollera att processen kan skriva till `server/data/`. |

---

## Utveckling

```powershell
npm run dev         # API (tsx watch) + Vite med /api-proxy
npm run typecheck   # server + web
npm run build       # produktionsbygge
npm start           # kör byggd server
```

Frontend använder hash-routing (`#/hosts`, `#/scripts`, …) så att appen kan serveras statiskt utan serverkonfiguration.

### Lägga till ett eget skript

Skapa det i gränssnittet under **Skript → Nytt skript**. Det sparas i `db.json` och kan köras mot valfria datorer. Inbyggda skript kan redigeras men inte tas bort – spara då som ett nytt skript.

### Lägga till en provider

Implementera `collectAll`/`collectOne`-mönstret i `server/src/providers/` och välj i `server/src/providers/index.ts`. Hälsologiken i `server/src/lib/health.ts` återanvänds automatiskt.
