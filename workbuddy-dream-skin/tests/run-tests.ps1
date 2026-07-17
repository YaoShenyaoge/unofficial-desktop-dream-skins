$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot

$requiredFiles = @(
  'README.md',
  'SKILL.md',
  'agents\openai.yaml',
  'assets\abstract-hero.svg',
  'assets\abstract-portrait.svg',
  'assets\abstract-polaroid.svg',
  'assets\workbuddy-dream-skin.css',
  'assets\renderer-inject.js',
  'docs\ASSETS.md',
  'scripts\injector.mjs',
  'scripts\install-workbuddy-dream-skin.ps1',
  'scripts\start-workbuddy-dream-skin.ps1',
  'scripts\restore-workbuddy-dream-skin.ps1',
  'scripts\verify-workbuddy-dream-skin.ps1',
  'references\runtime-notes.md'
)
foreach ($relative in $requiredFiles) {
  if (-not (Test-Path -LiteralPath (Join-Path $Root $relative))) { throw "Missing required file: $relative" }
}

$template = Get-Content -LiteralPath (Join-Path $Root 'assets\renderer-inject.js') -Raw
foreach ($placeholder in '__WORKBUDDY_CSS_JSON__','__WORKBUDDY_ABSTRACT_HERO_JSON__','__WORKBUDDY_ABSTRACT_TASK_PORTRAIT_JSON__','__WORKBUDDY_ABSTRACT_POLAROID_JSON__') {
  if (-not $template.Contains($placeholder)) { throw "Renderer template placeholder missing: $placeholder" }
}

$css = Get-Content -LiteralPath (Join-Path $Root 'assets\workbuddy-dream-skin.css') -Raw
foreach ($requiredCss in '#workbuddy-dream-hero','pointer-events:none','--wb-dream-abstract-hero','--wb-dream-abstract-task-portrait','main-content--chat.workbuddy-dream-task::before','_assistantMessageContent_','_codeBlock_','workbuddy-dream-composer') {
  if (-not $css.Contains($requiredCss)) { throw "Required neutral-theme CSS is missing: $requiredCss" }
}

foreach ($asset in 'assets\abstract-hero.svg','assets\abstract-portrait.svg','assets\abstract-polaroid.svg') {
  $svg = Get-Content -LiteralPath (Join-Path $Root $asset) -Raw
  if ($svg -notmatch '<svg\b' -or $svg -notmatch '\bviewBox=') { throw "Theme asset is not a valid SVG shell: $asset" }
  if ($svg -match '<image\b|<script\b|(?:href|xlink:href)\s*=\s*["'']https?://') {
    throw "Theme asset must be self-contained and non-raster: $asset"
  }
}

if (Get-ChildItem -LiteralPath (Join-Path $Root 'assets') -Filter '*.png' -File -ErrorAction SilentlyContinue) {
  throw 'Public WorkBuddy assets must not include PNG theme images.'
}

$injector = Get-Content -LiteralPath (Join-Path $Root 'scripts\injector.mjs') -Raw
if ($injector -notmatch 'data:image/svg\+xml;base64' -or $injector -notmatch 'abstract-hero\.svg') {
  throw 'Injector does not package the neutral SVG assets as SVG data URLs.'
}

$installer = Get-Content -LiteralPath (Join-Path $Root 'scripts\install-workbuddy-dream-skin.ps1') -Raw
$starter = Get-Content -LiteralPath (Join-Path $Root 'scripts\start-workbuddy-dream-skin.ps1') -Raw
if ($installer -match '\$shortcut\.Arguments\s*=\s*"[^"\r\n]*-RestartExisting') {
  throw 'Installer shortcut must not force -RestartExisting.'
}
if ($installer -match 'E:\\workbuddy' -or $starter -match 'E:\\workbuddy') {
  throw 'A machine-specific WorkBuddy path remains in a public script.'
}
if ($starter -notmatch '\[string\]\$WorkBuddyPath' -or $starter -notmatch 'WORKBUDDY_EXE') {
  throw 'Start script must support configurable WorkBuddy executable discovery.'
}
if ($starter -notmatch '(?s)function\s+Test-WorkBuddyDebug.*?try\s*\{.*?--discover.*?\}\s*catch\s*\{.*?return\s+\$false' -or
    $starter -notmatch '(?s)function\s+Test-DreamSkinVerification.*?try\s*\{.*?--verify.*?\}\s*catch\s*\{.*?return\s+\$false') {
  throw 'Expected-failure CDP probe commands must be caught and converted to boolean results.'
}

$node = (Get-Command node -ErrorAction Stop).Source
& $node --check (Join-Path $Root 'scripts\injector.mjs')
if ($LASTEXITCODE -ne 0) { throw 'injector.mjs does not parse.' }

foreach ($script in Get-ChildItem -LiteralPath (Join-Path $Root 'scripts') -Filter '*.ps1') {
  $tokens = $null; $errors = $null
  [void][System.Management.Automation.Language.Parser]::ParseFile($script.FullName, [ref]$tokens, [ref]$errors)
  if ($errors.Count) { throw "PowerShell parser errors in $($script.Name): $($errors[0].Message)" }
}

$legacyPattern = '毛晓彤|Mao Xiaotong|maoxiaotong|薛凯琪|Fiona|Arina|桥本有菜|dream-reference|arina-reference|workbuddy-hero\.png|maoxiaotong-portrait\.png|maoxiaotong-polaroid\.png'
$textFiles = Get-ChildItem -LiteralPath $Root -Recurse -File | Where-Object {
  $_.Extension -in '.md','.mjs','.js','.css','.ps1','.yaml','.yml','.svg' -and $_.FullName -notlike "$(Join-Path $Root 'tests')\*"
}
if ($textFiles | Select-String -Pattern $legacyPattern -CaseSensitive:$false) {
  throw 'Person-specific or retired-theme references remain in public project text.'
}

Write-Host 'All public WorkBuddy Dream Skin static tests passed.'
