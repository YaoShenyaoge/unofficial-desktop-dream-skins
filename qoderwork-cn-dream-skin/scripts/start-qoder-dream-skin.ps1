[CmdletBinding()]
param(
  [switch]$RestartExisting,
  [string]$ProfileParent,
  [switch]$ForegroundInjector
)

$ErrorActionPreference = 'Stop'
$SkillRoot = Split-Path -Parent $PSScriptRoot
$Injector = Join-Path $PSScriptRoot 'injector.mjs'
$StateRoot = Join-Path $env:LOCALAPPDATA 'QoderWorkCNDreamSkin'
$StatePath = Join-Path $StateRoot 'state.json'
$StdoutPath = Join-Path $StateRoot 'injector.log'
$StderrPath = Join-Path $StateRoot 'injector-error.log'
New-Item -ItemType Directory -Force -Path $StateRoot | Out-Null

function Get-QoderExecutable {
  $registryRoots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  $candidates = @()
  Get-ItemProperty $registryRoots -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -eq 'QoderWork CN' } |
    ForEach-Object {
      if ($_.InstallLocation) { $candidates += (Join-Path $_.InstallLocation 'QoderWork CN.exe') }
      if ($_.DisplayIcon) {
        $icon = $_.DisplayIcon.Trim('"') -replace ',\d+$', ''
        $candidates += (Join-Path (Split-Path -Parent $icon) 'QoderWork CN.exe')
      }
      if ($_.UninstallString -match '^"(?<path>[^"]+)"') {
        $candidates += (Join-Path (Split-Path -Parent $Matches.path) 'QoderWork CN.exe')
      }
    }
  return $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}

function Test-QoderDebug([string]$NodePath, [string]$DataDirectory) {
  & $NodePath $Injector --discover --data-dir $DataDirectory --timeout-ms 900 *> $null
  return $LASTEXITCODE -eq 0
}

function Stop-TrackedInjector([int]$ProcessId) {
  if ($ProcessId -le 0) { return }
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
  if ($process -and $process.Name -eq 'node.exe' -and $process.CommandLine -like "*$Injector*") {
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
  }
}

$node = (Get-Command node -ErrorAction Stop).Source
$qoderExe = Get-QoderExecutable
if (-not $qoderExe) { throw 'QoderWork CN installation was not found.' }
$signature = Get-AuthenticodeSignature -LiteralPath $qoderExe
if ($signature.Status -ne 'Valid') { throw "QoderWork CN executable signature is not valid: $($signature.Status)" }

$DataDir = Join-Path $env:APPDATA 'QoderWork CN'
$arguments = @('--remote-debugging-port=0')
if ($ProfileParent) {
  $ProfileParent = [System.IO.Path]::GetFullPath($ProfileParent)
  New-Item -ItemType Directory -Force -Path $ProfileParent | Out-Null
  $DataDir = Join-Path $ProfileParent 'QoderWork CN'
  $profileArgument = Join-Path $ProfileParent 'profile'
  $arguments += "--user-data-dir=$profileArgument"
}

$qoderProcesses = @(Get-CimInstance Win32_Process -Filter "Name = 'QoderWork CN.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.ExecutablePath -and [string]::Equals($_.ExecutablePath, $qoderExe, [System.StringComparison]::OrdinalIgnoreCase) })
$debugReady = Test-QoderDebug $node $DataDir

if (-not $debugReady -and $qoderProcesses.Count -gt 0) {
  if (-not $RestartExisting) {
    throw 'QoderWork CN is already running without a discoverable Dream Skin debug endpoint. Close it or rerun with -RestartExisting.'
  }
  $mainProcesses = @($qoderProcesses | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } |
    Where-Object { $_.MainWindowHandle -ne 0 })
  foreach ($process in $mainProcesses) { [void]$process.CloseMainWindow() }
  Start-Sleep -Seconds 2
  foreach ($process in $qoderProcesses) { Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 600
}

if (-not (Test-QoderDebug $node $DataDir)) {
  $activePortPath = Join-Path $DataDir 'DevToolsActivePort'
  Remove-Item -LiteralPath $activePortPath -Force -ErrorAction SilentlyContinue
  Start-Process -FilePath $qoderExe -ArgumentList $arguments -WorkingDirectory (Split-Path -Parent $qoderExe) | Out-Null
}

$deadline = (Get-Date).AddSeconds(35)
while (-not (Test-QoderDebug $node $DataDir)) {
  if ((Get-Date) -ge $deadline) { throw "QoderWork CN did not expose a valid loopback CDP endpoint under: $DataDir" }
  Start-Sleep -Milliseconds 450
}

$discoveryText = (& $node $Injector --discover --data-dir $DataDir --timeout-ms 3000 | Out-String)
$discovery = $discoveryText | ConvertFrom-Json

if (Test-Path -LiteralPath $StatePath) {
  try {
    $old = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
    if ($old.injectorPid) { Stop-TrackedInjector ([int]$old.injectorPid) }
  } catch {}
}

if ($ForegroundInjector) {
  & $node $Injector --watch --data-dir $DataDir
  exit $LASTEXITCODE
}

$injectorArguments = "`"$Injector`" --watch --data-dir `"$DataDir`""
$daemon = Start-Process -FilePath $node -ArgumentList $injectorArguments -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput $StdoutPath -RedirectStandardError $StderrPath

@{
  dataDir = $DataDir
  port = $discovery.port
  injectorPid = $daemon.Id
  qoderExecutable = $qoderExe
  startedAt = (Get-Date).ToString('o')
  skillRoot = $SkillRoot
  profileParent = $ProfileParent
} | ConvertTo-Json | Set-Content -LiteralPath $StatePath -Encoding utf8

$verified = $false
for ($attempt = 0; $attempt -lt 45; $attempt++) {
  Start-Sleep -Milliseconds 650
  & $node $Injector --verify --data-dir $DataDir --timeout-ms 2500 *> $null
  if ($LASTEXITCODE -eq 0) { $verified = $true; break }
}
if (-not $verified) { throw 'Dream Skin launched but verification failed. See the injector logs.' }

Write-Host "QoderWork CN Dream Skin is active on loopback port $($discovery.port)."
