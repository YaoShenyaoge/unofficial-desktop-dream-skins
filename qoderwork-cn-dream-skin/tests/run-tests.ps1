[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$required = @(
  'README.md', 'SKILL.md', 'agents\openai.yaml', 'docs\SAFETY.md',
  'assets\abstract-hero.svg', 'assets\abstract-task.svg', 'assets\abstract-accent.svg',
  'assets\qoder-dream-skin.css', 'assets\renderer-inject.js',
  'scripts\injector.mjs', 'scripts\install-qoder-dream-skin.ps1',
  'scripts\start-qoder-dream-skin.ps1', 'scripts\restore-qoder-dream-skin.ps1',
  'scripts\verify-qoder-dream-skin.ps1'
)

$missing = @($required | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Root $_)) })
if ($missing.Count) { throw "Missing required files: $($missing -join ', ')" }

$parseFailures = @()
Get-ChildItem -LiteralPath (Join-Path $Root 'scripts') -Filter '*.ps1' -File | ForEach-Object {
  $tokens = $null
  $errors = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$tokens, [ref]$errors)
  if ($errors.Count) { $parseFailures += "$($_.Name): $($errors.Message -join '; ')" }
}
if ($parseFailures.Count) { throw ($parseFailures -join [Environment]::NewLine) }

$launcher = Get-Content -LiteralPath (Join-Path $Root 'scripts\start-qoder-dream-skin.ps1') -Raw
$quietNodeHelper = [regex]::Match($launcher, '(?s)function Invoke-QoderNodeQuietly\s*\{.*?(?=function Test-QoderDebug)')
if (-not $quietNodeHelper.Success -or
    $quietNodeHelper.Value -notmatch '\$ErrorActionPreference = ''Continue''' -or
    $quietNodeHelper.Value -notmatch '\$previousErrorActionPreference') {
  throw 'The launcher must locally tolerate expected non-zero CDP probe results under ErrorActionPreference=Stop.'
}
$debugProbe = [regex]::Match($launcher, '(?s)function Test-QoderDebug\b.*?(?=function Stop-TrackedInjector)')
if (-not $debugProbe.Success -or $debugProbe.Value -notmatch 'Invoke-QoderNodeQuietly') {
  throw 'CDP discovery must use the quiet expected-failure helper.'
}
$verificationLoop = [regex]::Match($launcher, '(?s)\$verified = \$false.*?(?=if \(-not \$verified\))')
if (-not $verificationLoop.Success -or $verificationLoop.Value -notmatch 'Invoke-QoderNodeQuietly') {
  throw 'CDP verification retries must use the quiet expected-failure helper.'
}

$node = (Get-Command node -ErrorAction Stop).Source
& $node --check (Join-Path $Root 'scripts\injector.mjs')
if ($LASTEXITCODE -ne 0) { throw 'injector.mjs failed node --check.' }
& $node -e "if(typeof fetch!=='function'||typeof WebSocket!=='function')process.exit(2)"
if ($LASTEXITCODE -ne 0) { throw 'Node.js must provide global fetch and WebSocket.' }

$template = Get-Content -LiteralPath (Join-Path $Root 'assets\renderer-inject.js') -Raw
foreach ($placeholder in @('__QODER_CSS_JSON__', '__QODER_HERO_ART_JSON__', '__QODER_TASK_ART_JSON__', '__QODER_ACCENT_ART_JSON__')) {
  if (([regex]::Matches($template, [regex]::Escape($placeholder))).Count -ne 1) {
    throw "Renderer placeholder must occur exactly once: $placeholder"
  }
}
$taskCss = Get-Content -LiteralPath (Join-Path $Root 'assets\qoder-dream-skin.css') -Raw
if ($template -notmatch 'ensureTaskBackdrop' -or $template -notmatch 'qoderwork-cn-dream-task-backdrop' -or
    $taskCss -notmatch '#qoderwork-cn-dream-task-backdrop' -or $taskCss -notmatch 'pointer-events:none' -or
    $taskCss -notmatch 'qoder-dream-task-surface pre') {
  throw 'Task-page background must be noninteractive and preserve a readable code surface.'
}

foreach ($asset in @('assets\abstract-hero.svg', 'assets\abstract-task.svg', 'assets\abstract-accent.svg')) {
  $assetPath = Join-Path $Root $asset
  $svg = Get-Content -LiteralPath $assetPath -Raw
  if ($svg.Length -lt 512) { throw "Theme SVG is unexpectedly small: $asset" }
  try { [xml]$parsed = $svg } catch { throw "Theme SVG is not valid XML: $asset" }
  if ($parsed.DocumentElement.LocalName -ne 'svg') { throw "Theme asset is not an SVG: $asset" }
}

$injector = Get-Content -LiteralPath (Join-Path $Root 'scripts\injector.mjs') -Raw
if ($injector -notmatch 'data:image/svg\+xml;base64') {
  throw 'Injector must serialize the public theme assets as SVG data URLs.'
}
if ($injector -notmatch 'abstract-task\.svg' -or $injector -notmatch 'taskArtDataUrl') {
  throw 'Task-page background must load the public SVG asset through the injection payload.'
}

$payloadCheck = @'
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[1];
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const toDataUrl = (name) => `data:image/svg+xml;base64,${Buffer.from(read(name), 'utf8').toString('base64')}`;
const payload = read('assets/renderer-inject.js')
  .replace('__QODER_CSS_JSON__', JSON.stringify(read('assets/qoder-dream-skin.css')))
  .replace('__QODER_HERO_ART_JSON__', JSON.stringify(toDataUrl('assets/abstract-hero.svg')))
  .replace('__QODER_TASK_ART_JSON__', JSON.stringify(toDataUrl('assets/abstract-task.svg')))
  .replace('__QODER_ACCENT_ART_JSON__', JSON.stringify(toDataUrl('assets/abstract-accent.svg')));
if (/__QODER_(?:CSS|HERO_ART|TASK_ART|ACCENT_ART)_JSON__/.test(payload)) process.exit(3);
new Function(payload);
'@
& $node -e $payloadCheck $Root
if ($LASTEXITCODE -ne 0) { throw 'Rendered SVG injection payload is not valid JavaScript.' }

$rasterAssets = Get-ChildItem -LiteralPath (Join-Path $Root 'assets') -File |
  Where-Object { $_.Extension -in @('.png', '.jpg', '.jpeg', '.webp', '.gif') }
if ($rasterAssets) { throw "Public theme assets must be SVG only: $($rasterAssets.Name -join ', ')" }

$forbiddenPattern = '毛晓彤|Mao Xiaotong|maoxiaotong|听说很好吃|薛凯琪|桥本有菜|Fiona|Arina'
$publicText = Get-ChildItem -LiteralPath $Root -Recurse -File |
  Where-Object { $_.Extension -in @('.md', '.js', '.mjs', '.css', '.ps1', '.yaml', '.svg') -and $_.FullName -ne $PSCommandPath } |
  ForEach-Object { Get-Content -LiteralPath $_.FullName -Raw }
if ($publicText -match $forbiddenPattern) { throw 'Private or legacy celebrity/theme references remain in public project text.' }

Write-Host 'All QoderWork CN Abstract Dream Skin static tests passed.'
