[CmdletBinding()]
param(
  [string]$ScreenshotPath,
  [switch]$Reload,
  [string]$DataDir
)

$ErrorActionPreference = 'Stop'
$node = (Get-Command node -ErrorAction Stop).Source
$injector = Join-Path $PSScriptRoot 'injector.mjs'
$statePath = Join-Path $env:LOCALAPPDATA 'QoderWorkCNDreamSkin\state.json'

if (-not $DataDir -and (Test-Path -LiteralPath $statePath)) {
  try {
    $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    if ($state.dataDir) { $DataDir = [string]$state.dataDir }
  } catch {}
}
if (-not $DataDir) { $DataDir = Join-Path $env:APPDATA 'QoderWork CN' }

$arguments = @($injector, '--verify', '--data-dir', $DataDir)
if ($Reload) { $arguments += '--reload' }
if ($ScreenshotPath) { $arguments += @('--screenshot', $ScreenshotPath) }
& $node @arguments
exit $LASTEXITCODE
