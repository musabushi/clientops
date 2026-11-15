# Startar ClientOps i produktionsläge (bygget i web/dist + server/dist).
# Används av den schemalagda uppgiften, men kan också köras manuellt.

[CmdletBinding()]
param(
    [int]$Port = 5177,
    [string]$Actor = $env:CLIENTOPS_ACTOR,
    [string]$LogDir
)

$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

if (-not $LogDir) {
    $LogDir = Join-Path $root 'logs'
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    throw 'Node.js hittades inte i PATH. Installera Node.js LTS eller lägg node.exe i PATH.'
}

$serverEntry = Join-Path $root 'server\dist\index.js'
$webIndex = Join-Path $root 'web\dist\index.html'
if (-not (Test-Path $serverEntry) -or -not (Test-Path $webIndex)) {
    throw 'Bygget saknas. Kör "npm ci" och "npm run build" i projektmappen först.'
}

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$logFile = Join-Path $LogDir ('clientops-{0}.log' -f (Get-Date -Format 'yyyyMMdd'))

$env:PORT = "$Port"
$env:NODE_ENV = 'production'
if ($Actor) {
    $env:CLIENTOPS_ACTOR = $Actor
}

$started = "[{0}] Startar ClientOps på port {1} som {2}\{3} (PID sparas i loggen)" -f `
    (Get-Date -Format 'o'), $Port, $env:USERDOMAIN, $env:USERNAME
$started | Tee-Object -FilePath $logFile -Append

try {
    & $node.Source $serverEntry *>&1 | Tee-Object -FilePath $logFile -Append
}
finally {
    $stopped = "[{0}] ClientOps avslutades (exitkod {1})" -f (Get-Date -Format 'o'), $LASTEXITCODE
    $stopped | Tee-Object -FilePath $logFile -Append
}
