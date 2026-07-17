[CmdletBinding()]
param(
  [string]$InstallRoot = (Join-Path $HOME '.codex\skills\qoderwork-cn-dream-skin'),
  [switch]$NoShortcuts
)

$ErrorActionPreference = 'Stop'
$SourceRoot = Split-Path -Parent $PSScriptRoot
$StateRoot = Join-Path $env:LOCALAPPDATA 'QoderWorkCNDreamSkin'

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

$node = (Get-Command node -ErrorAction Stop).Source
& $node -e "if (typeof fetch !== 'function' || typeof WebSocket !== 'function') process.exit(2)"
if ($LASTEXITCODE -ne 0) { throw 'Node.js 22 or later is required.' }

$qoderExe = Get-QoderExecutable
if (-not $qoderExe) { throw 'QoderWork CN installation was not found in the Windows uninstall registry.' }
$signature = Get-AuthenticodeSignature -LiteralPath $qoderExe
if ($signature.Status -ne 'Valid') { throw "QoderWork CN executable signature is not valid: $($signature.Status)" }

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
if (-not $NoShortcuts) {
  $shell = New-Object -ComObject WScript.Shell
  $desktop = [Environment]::GetFolderPath('Desktop')
  $startMenu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
  $powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
  $startScript = Join-Path $InstallRoot 'scripts\start-qoder-dream-skin.ps1'
  $restoreScript = Join-Path $InstallRoot 'scripts\restore-qoder-dream-skin.ps1'

  foreach ($folder in @($desktop, $startMenu)) {
    $shortcut = $shell.CreateShortcut((Join-Path $folder 'QoderWork CN Dream Skin.lnk'))
    $shortcut.TargetPath = $powershell
    $shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$startScript`" -RestartExisting"
    $shortcut.WorkingDirectory = $InstallRoot
    $shortcut.Description = 'Launch QoderWork CN with the reversible Dream Skin'
    $shortcut.IconLocation = "$qoderExe,0"
    $shortcut.Save()
  }

  $restore = $shell.CreateShortcut((Join-Path $desktop 'QoderWork CN Dream Skin - Restore.lnk'))
  $restore.TargetPath = $powershell
  $restore.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$restoreScript`""
  $restore.WorkingDirectory = $InstallRoot
  $restore.Description = 'Remove the live QoderWork CN Dream Skin'
  $restore.IconLocation = "$qoderExe,0"
  $restore.Save()
}

Write-Host "QoderWork CN Dream Skin installed at: $InstallRoot"
Write-Host 'Launch it with the desktop shortcut or start-qoder-dream-skin.ps1.'
