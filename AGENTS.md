# AGENTS.md – ClientOps

Instruktioner för AI-agenter (OpenCode m.fl.) som arbetar i det här repot. Läs även `README.md` (funktioner och API) och `DEPLOY.md` (drift och live-krav) innan du gör större ändringar.

## Projektet i korthet

ClientOps är ett Windows-centrerat IT-supportverktyg: inventarium, hälsa/larm, IP- och diskstatus, fjärrkörning av PowerShell via WinRM och Active Directory. Gränssnittet är på svenska och körs lokalt.

- **Stack:** React 19 + Vite 7 i `web/`, Node + TypeScript + Express 5 i `server/`. npm workspaces.
- **Autentisering:** inga lagrade lösenord. Allt körs med processens Windows-identitet (Kerberos/NTLM via WinRM).
- **Persistens:** `server/data/db.json` (JSON, atomisk skrivning). Filen är git-ignorerad och skapas med demodata om den saknas.
- **Lägen:** `settings.mode` är `demo` (standard, deterministisk fejkdata) eller `live` (WinRM + RSAT).

## Kommandon

```powershell
npm install          # första gången
npm run dev          # API :5177 + Vite :5173 (proxy /api)
npm run typecheck    # server + web – kör alltid före commit
npm run build        # web/dist + server/dist
npm start            # serverar bygget på :5177
```

Krav: Node 20.19+ eller 22.12+ (Vite 7).

## Arkitektur

```
server/src/
  index.ts          Express-app, mountar alla routes under /api, SPA-fallback
  types.ts          Källa till sanningen för domänmodellen
  routes/           system, settings, dashboard, hosts, scripts, jobs, ad, audit
  services/         monitoring (dashboard), runner (jobb), demo-output (simulerad utdata)
  providers/        hosts-demo, hosts-live, index.ts (väljer provider via isDemoMode)
  ad/               demo- och live-implementation, index.ts (väljer)
  lib/              store, seed, defaults, health, powershell, jobs, audit, system
  data/catalog.ts   statisk demokatalog (17 datorer)

web/src/
  App.tsx           hash-routing (#/dashboard …), sidopanel, global sökning, host-drawer
  pages/            Dashboard, Hosts, HostDetail, Scripts, ActiveDirectory, AuditLog, SettingsPage
  components/       ui.tsx (Card, Modal, Drawer, Switch …), Icon.tsx, Charts.tsx, Toast.tsx
  hooks/useApi.ts   useApi (polling) + useJobStream (SSE)
  lib/format.ts     svenska format, labels
  styles.css        hela designsystemet, mörkt "ops"-tema
```

### Dataflöde

1. `GET /api/dashboard` / `GET /api/hosts` hämtar snapshots via vald provider.
2. `applyHealth()` i `lib/health.ts` beräknar larm, status och hälsopoäng utifrån inställningarna. Reglerna måste vara identiska för demo och live.
3. `POST /api/jobs/run` skapar ett jobb per dator och kör asynkront. Frontend lyssnar på `GET /api/jobs/:id/stream` (SSE: `line`, `status`, `end`).
4. Alla skrivande operationer loggas med `audit()`.

## Konventioner

- **Språk:** all UI-text på svenska. Kod, typer och kommentarer på engelska. Använd `sv-SE`-formatering (hjälpfunktionerna i `web/src/lib/format.ts`, `sv()` i `server/src/lib/health.ts`).
- **Inga externa UI-bibliotek.** Bygg komponenter i `components/ui.tsx`, ikoner i `Icon.tsx` (lägg till nya namn där) och all styling i `styles.css`. Inga CSS-moduler eller Tailwind.
- **Typer:** `server/src/types.ts` är källan. `web/src/types.ts` speglar dem – uppdatera båda.
- **Server:** ESM, importer med `.js`-ändelse, Express 5. Nya routes mountas i `server/src/index.ts`.
- **Databasen:** ändra bara via `store.data` + `store.save()`. Skriv inte direkt till filen. Nya domänfält kräver migrering/default i `lib/store.ts` eller `lib/health.ts`.
- **PowerShell:** använd `lib/powershell.ts` (`runPowerShell`, `runPowerShellJson`, `streamPowerShell`). Skicka skript via base64 i `services/runner.ts`. Använd `String.raw` och `ConvertTo-Json -InputObject`; undvik `${` inuti TypeScript-template-strängar.
- **Frontend-data:** använd `useApi` (intervall i ms) och `useJobStream`; hämta inte direkt med `fetch` i sidorna. Pollingintervallet för dashboard/datorer kommer från `settings.refreshSeconds` via props från `App.tsx`.
- **Tillgänglighet:** ikonknappar ska ha `aria-label`; modaler/drawer använder `role="dialog"`, `aria-modal` och stängknapp.

## Säkerhetsregler (får inte kringgås)

- **Read-only:** `settings.readOnly` blockerar `POST /api/jobs/run` (403) och AD-ändringar (403).
- **Destruktiva kommandon:** `DANGEROUS` i `server/src/routes/jobs.ts` matchas mot skriptet. Vid träff och `settings.requireConfirm` svarar API:t `409 { requiresConfirmation, matches }` tills klienten skickar `confirmed: true`. Nya farliga kommandon ska läggas till där.
- **Gränser:** max 25 mål per körning, max 20 000 tecken skript, timeout från `settings.scriptTimeoutSeconds`.
- **Revision:** varje skrivande åtgärd ska anropa `audit()` med `action`, `target`, `detail`, `result`.
- **Hemligheter:** lägg aldrig credentials, tokens eller `server/data/db.json` i git.

## Demo vs live

- Demo: `providers/hosts-demo.ts`, `data/catalog.ts`, `ad/demo.ts`, `services/demo-output.ts`. Deterministiskt och utan externa anrop. 17 datorer, 9 inbyggda skript.
- Live: `providers/hosts-live.ts` (ett `Invoke-Command` per dator) och `ad/live.ts` (RSAT). Fel faller tillbaka på `offlineSnapshot()` i stället för att krascha.
- AD utan modul/domän kastar `AdUnavailableError` → `503` med förklarande banner i UI:t.
- **Känd begränsning:** live-läget är inte testat i den här miljön (WORKGROUP, RSAT saknas). Verifiera mot en domänansluten server innan det anses klart.

## Status

MVP är klar och verifierad i demo-läge: alla sidor, skriptkörning med SSE, destruktiv-bekräftelse, read-only, AD-medlemskap och revisionslogg. `npm run typecheck` och `npm run build` går igenom. Produktionsläge är testat.

Möjliga nästa steg: autentisering framför webbgränssnittet, schemalagda inventeringar, fler skriptmallar, automatiska tester (Vitest/Playwright), samt verifiering av live-läget.

## Arbetsflöde

1. Läs berörda filer och `README.md` innan du ändrar beteende.
2. Håll ändringar små och följ befintlig stil.
3. Kör `npm run typecheck` och `npm run build`.
4. Verifiera i demo-läget i webbläsaren (starta `npm run dev`).
5. Uppdatera `README.md`/`DEPLOY.md` om API, inställningar eller drift ändras.
6. Committa med kort, beskrivande meddelande och pusha till `origin master`.

Definition of done: typkontroll och bygge gröna, demo-UI fungerar, säkerhetsreglerna ovan respekterade, ingen datafil eller hemlighet i commiten.
