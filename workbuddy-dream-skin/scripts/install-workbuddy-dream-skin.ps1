[CmdletBinding()]
param(
  [string]$InstallRoot = (Join-Path $HOME '.codex\skills\workbuddy-dream-skin'),
  [switch]$NoShortcuts,
  [string]$WorkBuddyPath
)

$ErrorActionPreference = 'Stop'
$SourceRoot = Split-Path -Parent $PSScriptRoot
$StateRoot = Join-Path $env:LOCALAPPDATA 'WorkBuddyDreamSkin'
$ConfigPath = Join-Path $StateRoot 'config.json'

function Get-WorkBuddyExecutable([string]$PreferredPath) {
  $registryRoots = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
  )
  $candidates = @()
  if ($PreferredPath) { $candidates += $PreferredPath.Trim('"') }
  if ($env:WORKBUDDY_EXE) { $candidates += $env:WORKBUDDY_EXE.Trim('"') }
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

$node = (Get-Command node -ErrorAction Stop).Source
& $node -e "if (typeof fetch !== 'function' || typeof WebSocket !== 'function') process.exit(2)"
if ($LASTEXITCODE -ne 0) { throw 'Node.js 22 or later is required.' }

$workBuddyExe = Get-WorkBuddyExecutable $WorkBuddyPath
if (-not $workBuddyExe) { throw 'WorkBuddy installation was not found. Pass -WorkBuddyPath or set WORKBUDDY_EXE.' }
$signature = Get-AuthenticodeSignature -LiteralPath $workBuddyExe
if ($signature.Status -ne 'Valid') { throw "WorkBuddy executable signature is not valid: $($signature.Status)" }

& (Join-Path $SourceRoot 'tests\run-tests.ps1')

$sourceResolved = (Resolve-Path -LiteralPath $SourceRoot).Path.TrimEnd('\')
$installResolved = [System.IO.Path]::GetFullPath($InstallRoot).TrimEnd('\')
if (-not [string]::Equals($sourceResolved, $installResolved, [System.StringComparison]::OrdinalIgnoreCase)) {
  New-Item -ItemType Directory -Force -Path $InstallRoot | Out-Null
  Get-ChildItem -LiteralPath $SourceRoot -Force | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination $InstallRoot -Recurse -Force
  }
}

New-Item -ItemType Directory -Force -Path $StateRoot | Out-Null
@{
  schemaVersion = 1
  workBuddyExecutable = $workBuddyExe
  configuredAt = (Get-Date).ToString('o')
} | ConvertTo-Json | Set-Content -LiteralPath $ConfigPath -Encoding utf8
if (-not $NoShortcuts) {
  $shell = New-Object -ComObject WScript.Shell
  $desktop = [Environment]::GetFolderPath('Desktop')
  $startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  $powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
  $startScript = Join-Path $InstallRoot 'scripts\start-workbuddy-dream-skin.ps1'
  $restoreScript = Join-Path $InstallRoot 'scripts\restore-workbuddy-dream-skin.ps1'

  foreach ($folder in @($desktop, $startMenu)) {
    $shortcut = $shell.CreateShortcut((Join-Path $folder 'WorkBuddy Dream Skin.lnk'))
    $shortcut.TargetPath = $powershell
    $shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`""
    $shortcut.WorkingDirectory = $InstallRoot
    $shortcut.Description = 'Launch WorkBuddy with the reversible Dream Skin'
    $shortcut.IconLocation = "$workBuddyExe,0"
    $shortcut.Save()
  }

  $restore = $shell.CreateShortcut((Join-Path $desktop 'WorkBuddy Dream Skin - Restore.lnk'))
  $restore.TargetPath = $powershell
  $restore.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$restoreScript`""
  $restore.WorkingDirectory = $InstallRoot
  $restore.Description = 'Remove the live WorkBuddy Dream Skin'
  $restore.IconLocation = "$workBuddyExe,0"
  $restore.Save()
}

Write-Host "WorkBuddy Dream Skin installed at: $InstallRoot"
Write-Host 'Launch it with the desktop shortcut or start-workbuddy-dream-skin.ps1. Existing WorkBuddy instances are never restarted unless you pass -RestartExisting.'
