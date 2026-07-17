[CmdletBinding()]
param(
  [string]$WorkBuddyPath,
  [switch]$RestartExisting,
  [switch]$ForegroundInjector
)

$ErrorActionPreference = 'Stop'
$SkillRoot = Split-Path -Parent $PSScriptRoot
$Injector = Join-Path $PSScriptRoot 'injector.mjs'
$StateRoot = Join-Path $env:LOCALAPPDATA 'WorkBuddyDreamSkin'
$StatePath = Join-Path $StateRoot 'state.json'
$ConfigPath = Join-Path $StateRoot 'config.json'
$StdoutPath = Join-Path $StateRoot 'injector.log'
$StderrPath = Join-Path $StateRoot 'injector-error.log'
New-Item -ItemType Directory -Force -Path $StateRoot | Out-Null

function Get-ConfiguredWorkBuddyPath {
  if (-not (Test-Path -LiteralPath $ConfigPath)) { return $null }
  try {
    $configured = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    if ($configured.workBuddyExecutable) { return [string]$configured.workBuddyExecutable }
  } catch {}
  return $null
}

function Get-WorkBuddyExecutable([string]$PreferredPath) {
  $registryRoots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  $candidates = @()
  if ($PreferredPath) { $candidates += $PreferredPath.Trim('"') }
  if ($env:WORKBUDDY_EXE) { $candidates += $env:WORKBUDDY_EXE.Trim('"') }
  $configuredPath = Get-ConfiguredWorkBuddyPath
  if ($configuredPath) { $candidates += $configuredPath.Trim('"') }
  Get-ItemProperty $registryRoots -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -match '^WorkBuddy(\s|$)' } |
    ForEach-Object {
      if ($_.InstallLocation) { $candidates += (Join-Path $_.InstallLocation 'WorkBuddy.exe') }
      if ($_.DisplayIcon) { $candidates += (($_.DisplayIcon -replace ',\d+$','').Trim('"')) }
    }
  @($env:LOCALAPPDATA, $env:ProgramFiles, ${env:ProgramFiles(x86)}) |
    Where-Object { $_ } |
    ForEach-Object {
      $candidates += (Join-Path $_ 'WorkBuddy\WorkBuddy.exe')
      $candidates += (Join-Path $_ 'Programs\WorkBuddy\WorkBuddy.exe')
    }
  return $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}

function Test-WorkBuddyDebug([string]$NodePath) {
  # A missing CDP endpoint is the normal pre-launch state. With
  # $ErrorActionPreference = 'Stop', PowerShell can promote node's expected
  # non-zero probe result to a terminating NativeCommandError, so keep that
  # expected result inside this predicate.
  try {
    & $NodePath $Injector --discover --timeout-ms 1300 *> $null
    return $LASTEXITCODE -eq 0
  } catch {
    return $false
  }
}

function Test-DreamSkinVerification([string]$NodePath) {
  # Verification can legitimately fail while the watcher finishes injecting.
  # Treat only this retry probe as a boolean; the caller reports a real final
  # failure after the bounded retry window.
  try {
    & $NodePath $Injector --verify --timeout-ms 3000 *> $null
    return $LASTEXITCODE -eq 0
  } catch {
    return $false
  }
}

function Stop-TrackedInjector([int]$ProcessId) {
  if ($ProcessId -le 0) { return }
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
  if ($process -and $process.Name -eq 'node.exe' -and $process.CommandLine -like "*$Injector*") {
    Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue
  }
}

$node = (Get-Command node -ErrorAction Stop).Source
& $node -e "if (typeof fetch !== 'function' || typeof WebSocket !== 'function') process.exit(2)"
if ($LASTEXITCODE -ne 0) { throw 'Node.js 22 or later is required.' }

$workBuddyExe = Get-WorkBuddyExecutable $WorkBuddyPath
if (-not $workBuddyExe) { throw 'WorkBuddy installation was not found. Pass -WorkBuddyPath or set WORKBUDDY_EXE.' }
$signature = Get-AuthenticodeSignature -LiteralPath $workBuddyExe
if ($signature.Status -ne 'Valid') { throw "WorkBuddy executable signature is not valid: $($signature.Status)" }

$workBuddyProcesses = @(Get-CimInstance Win32_Process -Filter "Name = 'WorkBuddy.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.ExecutablePath -and [string]::Equals($_.ExecutablePath, $workBuddyExe, [System.StringComparison]::OrdinalIgnoreCase) })
$debugReady = Test-WorkBuddyDebug $node

if (-not $debugReady -and $workBuddyProcesses.Count -gt 0) {
  if (-not $RestartExisting) {
    throw 'WorkBuddy is already running without a discoverable Dream Skin debug endpoint. This command will not close it. Close it yourself, start it with CDP, or rerun with -RestartExisting.'
  }
  $mainProcesses = @($workBuddyProcesses | ForEach-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue } |
    Where-Object { $_.MainWindowHandle -ne 0 })
  foreach ($process in $mainProcesses) { [void]$process.CloseMainWindow() }
  Start-Sleep -Seconds 2
  foreach ($process in $workBuddyProcesses) { Stop-Process -Id $process.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 700
}

if (-not (Test-WorkBuddyDebug $node)) {
  Start-Process -FilePath $workBuddyExe -ArgumentList @('--remote-debugging-port=0') -WorkingDirectory (Split-Path -Parent $workBuddyExe) | Out-Null
}

$deadline = (Get-Date).AddSeconds(40)
while (-not (Test-WorkBuddyDebug $node)) {
  if ((Get-Date) -ge $deadline) { throw 'WorkBuddy did not expose a valid loopback CDP endpoint.' }
  Start-Sleep -Milliseconds 450
}

$discoveryText = (& $node $Injector --discover --timeout-ms 3000 | Out-String)
$discovery = $discoveryText | ConvertFrom-Json

if (Test-Path -LiteralPath $StatePath) {
  try {
    $old = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
    if ($old.injectorPid) { Stop-TrackedInjector ([int]$old.injectorPid) }
  } catch {}
}

if ($ForegroundInjector) {
  & $node $Injector --watch
  exit $LASTEXITCODE
}

$injectorArguments = "`"$Injector`" --watch"
$daemon = Start-Process -FilePath $node -ArgumentList $injectorArguments -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput $StdoutPath -RedirectStandardError $StderrPath

@{
  port = $discovery.port
  injectorPid = $daemon.Id
  workBuddyExecutable = $workBuddyExe
  startedAt = (Get-Date).ToString('o')
  skillRoot = $SkillRoot
} | ConvertTo-Json | Set-Content -LiteralPath $StatePath -Encoding utf8

$verified = $false
for ($attempt = 0; $attempt -lt 45; $attempt++) {
  Start-Sleep -Milliseconds 650
  if (Test-DreamSkinVerification $node) { $verified = $true; break }
}
if (-not $verified) { throw 'Dream Skin launched but verification failed. See the injector logs.' }

Write-Host "WorkBuddy Dream Skin is active on loopback port $($discovery.port)."
