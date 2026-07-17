[CmdletBinding()]
param(
  [string]$ScreenshotPath,
  [switch]$Reload,
  [int]$Port
)

$ErrorActionPreference = 'Stop'
$node = (Get-Command node -ErrorAction Stop).Source
$injector = Join-Path $PSScriptRoot 'injector.mjs'
$arguments = @($injector, '--verify')
if ($Port) { $arguments += @('--port', $Port) }
if ($Reload) { $arguments += '--reload' }
if ($ScreenshotPath) { $arguments += @('--screenshot', $ScreenshotPath) }
& $node @arguments
exit $LASTEXITCODE
