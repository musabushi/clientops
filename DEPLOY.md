# Driftsättning av ClientOps

Guide för att flytta och köra ClientOps på en annan dator – till exempel en arbetsdator eller en server på jobbet.

---

## 1. Välj miljö

| Miljö | Vad som fungerar |
| --- | --- |
| Vanlig arbetsdator (WORKGROUP) | Demo-läget fullt ut. Live-läget kan starta men når varken WinRM eller AD. |
| Domänansluten server/PC med RSAT | Demo och live. Rekommenderas för drift. |

Live-läget kräver att processen körs under ett **domänkonto** med åtkomst till klienterna.

---

## 2. Förbered datorn

1. Installera **Node.js LTS** (22 eller senare) från <https://nodejs.org>.
2. Saknar du administratörsrättigheter: ladda ner **zip-versionen** (`node-vXX-win-x64.zip`), packa upp till t.ex. `C:\Tools\node` och lägg sökvägen i `PATH` för användaren:
   ```powershell
   [Environment]::SetEnvironmentVariable(
     'Path',
     [Environment]::GetEnvironmentVariable('Path', 'User') + ';C:\Tools\node',
     'User'
   )
   ```
   Öppna en ny PowerShell och verifiera med `node -v` och `npm -v`.
3. Kontrollera att port **5177** är ledig: `Get-NetTCPConnection -LocalPort 5177 -ErrorAction SilentlyContinue`.

---

## 3. Flytta projektet

### Alternativ A – zip (enklast)

Kopiera `ClientOps-transfer.zip` (ligger bredvid projektmappen på källdatorn) till måldatorn och packa upp, t.ex. till `C:\ClientOps`.

Zippen innehåller källkod, `package-lock.json`, README och `server/data/db.json` (inventarium, skript, logg och inställningar). `node_modules` och byggfiler ingår inte.

Vill du börja med fräsch demodata: radera `server/data/db.json` efter uppackning.

### Alternativ B – Git

```powershell
git clone <privat-repo-eller-Azure-DevOps-URL> C:\ClientOps
```

Använd företagets interna Git om GitHub är blockerat.

---

## 4. Installera och bygg

```powershell
cd C:\ClientOps
npm ci
npm run build
```

`npm ci` kräver internet om `node_modules` inte följer med. `npm run build` skapar `web/dist` (frontend) och `server/dist` (backend).

Vill du bara provköra i utvecklingsläge:

```powershell
npm run dev      # API :5177 + Vite :5173
```

---

## 5. Starta i produktionsläge

```powershell
npm start        # serverar både API och webb på http://localhost:5177
```

Öppna <http://localhost:5177>.

### Som automatisk tjänst (rekommenderat)

Kör PowerShell **som administratör** i projektmappen:

```powershell
.\scripts\install-clientops-task.ps1 -Port 5177
```

Skriptet frågar efter kontot som ClientOps ska köras som. Använd ett domänkonto med åtkomst till klienterna. Uppgiften:

- startar automatiskt vid serverstart,
- startar om upp till fem gånger om den avslutas oväntat,
- loggar till `logs\clientops-YYYYMMDD.log`.

Starta direkt utan omstart:

```powershell
.\scripts\install-clientops-task.ps1 -Port 5177 -StartNow
```

Ta bort uppgiften:

```powershell
.\scripts\install-clientops-task.ps1 -Uninstall
```

### Manuell start med logg

```powershell
.\scripts\start-clientops.ps1 -Port 5177
```

---

## 6. Brandvägg och åtkomst

Som standard lyssnar servern på alla nätverkskort. Öppna porten endast för det interna nätet:

```powershell
New-NetFirewallRule -DisplayName "ClientOps" `
  -Direction Inbound -Protocol TCP -LocalPort 5177 `
  -Action Allow -RemoteAddress 10.20.0.0/24
```

> **Viktigt:** webbgränssnittet har ingen inloggning. Exponera inte porten mot internet. Kör bakom en reverse proxy med autentisering om flera ska nå det, eller begränsa åtkomsten till en administratörsgrupp.

---

## 7. Live-läge – krav

1. Verktyget körs från en **domänansluten** dator.
2. **WinRM** på klienterna:
   ```powershell
   Enable-PSRemoting -Force
   ```
3. Brandvägg: TCP 5985 (HTTP) eller 5986 (HTTPS) öppen från servern.
4. Tjänstekontot är medlem i `Remote Management Users` eller lokal administratör på målen. Vissa kollektionsjobb (Defender, BitLocker, hotfixar) kräver förhöjd behörighet.
5. **RSAT** för AD:
   ```powershell
   Add-WindowsCapability -Online -Name Rsat.ActiveDirectory.DS-LDS.Tools~~~~0.0.1.0
   ```
6. Verifiera:
   ```powershell
   Test-WSMan -ComputerName WS-1001
   Get-Module -ListAvailable ActiveDirectory
   ```

Byt sedan till **Live** under **Inställningar**. Inställningen sparas i `server/data/db.json`.

Arbetsgruppsmaskiner behöver dessutom `TrustedHosts` för WinRM:

```powershell
Set-Item WSMan:\localhost\Client\TrustedHosts -Value '*' -Force
```

Använd helst HTTPS eller explicita värdnamn i produktion.

---

## 8. Loggar och felsökning

| Symptom | Åtgärd |
| --- | --- |
| Sidan laddar inte | Kontrollera att processen körs: `Get-NetTCPConnection -LocalPort 5177`. Läs senaste filen i `logs\`. |
| `Bygget saknas` i startskriptet | Kör `npm ci` och `npm run build` i projektmappen. |
| `EADDRINUSE` | Porten används redan. Byt med `-Port 5180` i start- och installationsskriptet. |
| Alla datorer offline i live-läge | Kör `Test-WSMan -ComputerName <dator>` från servern. Kontrollera brandvägg och tjänstekontots rättigheter. |
| AD-fliken visar banner | RSAT saknas eller datorn är inte domänansluten. |
| Uppgiften startar inte | Kontrollera i Aktivitetshanteraren → Aktivitetsbiblioteket att kontot har "Logga in som batch-jobb" och att lösenordet inte gått ut. |
| Ändringar försvinner | Processen måste kunna skriva till `server\data\`. |

Testa API:t direkt:

```powershell
Invoke-RestMethod http://localhost:5177/api/system | ConvertTo-Json
```

---

## 9. Uppdatera en installation

```powershell
# 1. Stoppa
Stop-ScheduledTask -TaskName ClientOps

# 2. Säkerhetskopiera data
Copy-Item server\data\db.json server\data\db.backup.json

# 3. Lägg in nya filer (git pull eller ny zip), sedan:
npm ci
npm run build

# 4. Starta
Start-ScheduledTask -TaskName ClientOps
```

`db.json` innehåller inventarium, skript, logg och inställningar – säkerhetskopiera den före uppdateringar.

---

## 10. Flytta tillbaka / till en annan dator

1. Stoppa uppgiften på gamla datorn.
2. Kopiera projektmappen **utan** `node_modules`, `web\dist`, `server\dist` och `logs`.
3. Ta med `server\data\db.json` om du vill behålla data.
4. Följ steg 2–5 ovan på den nya datorn.
