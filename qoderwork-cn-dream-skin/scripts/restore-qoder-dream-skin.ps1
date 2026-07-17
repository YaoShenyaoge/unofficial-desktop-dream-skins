[CmdletBinding()]
param(
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$Injector = Join-Path $PSScriptRoot 'injector.mjs'
$StateRoot = Join-Path $env:LOCALAPPDATA 'QoderWorkCNDreamSkin'
$StatePath = Join-Path $StateRoot 'state.json'
$DataDir = Join-Path $env:APPDATA 'QoderWork CN'
$node = (Get-Command node -ErrorAction Stop).Source

function Stop-TrackedInjector([int]$ProcessId) {
  if ($ProcessId -le 0) { return }
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
  if ($process -and $process.Name -eq 'node.exe' -and $process.CommandLine -like "*$Injector*") {
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
  }
}

if (Test-Path -LiteralPath $StatePath) {
  try {
    $state = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
    if ($state.dataDir) { $DataDir = [string]$state.dataDir }
    if ($state.injectorPid) { Stop-TrackedInjector ([int]$state.injectorPid) }
  } catch {}
}

Start-Sleep -Milliseconds 250
$liveRemoved = $false
try {
  & $node $Injector --remove --data-dir $DataDir --timeout-ms 3000
  $liveRemoved = $LASTEXITCODE -eq 0
} catch {
  $liveRemoved = $false
}
Remove-Item -LiteralPath $StatePath -Force -ErrorAction SilentlyContinue

if ($Uninstall) {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  @(
    (Join-Path $desktop 'QoderWork CN Dream Skin.lnk'),
    (Join-Path $desktop 'QoderWork CN Dream Skin - Restore.lnk'),
    (Join-Path $startMenu 'QoderWork CN Dream Skin.lnk')
  ) | ForEach-Object { Remove-Item -LiteralPath $_ -Force -ErrorAction SilentlyContinue }
}

if ($liveRemoved) {
  Write-Host 'The live QoderWork CN Dream Skin was removed and verified.'
} else {
  Write-Host 'No live debuggable QoderWork CN renderer was available. The injector is stopped, so future normal launches are unskinned.'
}
