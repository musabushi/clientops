# Registrerar ClientOps som en schemalagd uppgift som startar vid serverstart.
# Kör PowerShell som administratör.
#
# Exempel:
#   .\scripts\install-clientops-task.ps1 -Port 5177
#   .\scripts\install-clientops-task.ps1 -TaskName ClientOps -Port 5177 -Actor "svc-clientops"
#   .\scripts\install-clientops-task.ps1 -Uninstall

[CmdletBinding()]
param(
    [string]$TaskName = 'ClientOps',
    [int]$Port = 5177,
    [string]$Actor = '',
    [string]$RunAsUser = "$env:USERDOMAIN\$env:USERNAME",
    [switch]$Uninstall,
    [switch]$StartNow
)

$ErrorActionPreference = 'Stop'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator
)

if ($Uninstall) {
    if (-not $isAdmin) {
        throw 'Kör PowerShell som administratör för att ta bort uppgiften.'
    }
    if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        "Tog bort den schemalagda uppgiften '$TaskName'."
    }
    else {
        "Ingen uppgift med namnet '$TaskName' hittades."
    }
    return
}

if (-not $isAdmin) {
    throw 'Kör PowerShell som administratör (högerklicka -> Kör som administratör).'
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$startScript = Join-Path $root 'scripts\start-clientops.ps1'
if (-not (Test-Path $startScript)) {
    throw "Hittar inte $startScript."
}

$arguments = '-NoProfile -ExecutionPolicy Bypass -File "{0}" -Port {1}' -f $startScript, $Port
if ($Actor) {
    $arguments += ' -Actor "{0}"' -f $Actor
}

$credential = Get-Credential -UserName $RunAsUser -Message @'
Ange kontot som ClientOps ska köras som.
Använd ett domänkonto med åtkomst till klienterna (WinRM) och Active Directory.
'@

if (-not $credential) {
    throw 'Inga uppgifter angavs – avbryter.'
}

$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -MultipleInstances IgnoreNew `
    -RestartCount 5 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -ExecutionTimeLimit (New-TimeSpan -Days 0)

$existing = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($existing) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -User $credential.UserName `
    -Password $credential.GetNetworkCredential().Password `
    -RunLevel Highest `
    -Description 'ClientOps – övervakning och fjärrkörning mot Windows-klienter.' | Out-Null

"Den schemalagda uppgiften '$TaskName' är registrerad."
"Kör som: $($credential.UserName)"
"Startar vid: serverstart (och automatiskt om den avslutas oväntat)"
"Loggar: $(Join-Path $root 'logs')"
"Adress: http://localhost:$Port"

if ($StartNow) {
    Start-ScheduledTask -TaskName $TaskName
    'Uppgiften startades nu.'
}
