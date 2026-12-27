# RastNegar Web Site Assembler (PowerShell 5.1+)
# Builds gitignored `_site/` from `web/` + `assets/{fonts,icons,branding}` with zero Node/npm.

$ErrorActionPreference = "Stop"

$webDir = $PSScriptRoot
$repoRoot = Split-Path -Parent $webDir
$siteDir = Join-Path $repoRoot "_site"
$assetsSrc = Join-Path $repoRoot "assets"
$assetsDst = Join-Path $siteDir "assets"

if (Test-Path $siteDir) {
    Remove-Item -Path $siteDir -Recurse -Force
}
New-Item -ItemType Directory -Path $siteDir -Force | Out-Null

# Copy web/ contents excluding assembly scripts
$excluded = @("assemble.ps1", "assemble.sh")
Get-ChildItem -Path $webDir -Force | ForEach-Object {
    if ($excluded -notcontains $_.Name) {
        Copy-Item -Path $_.FullName -Destination (Join-Path $siteDir $_.Name) -Recurse -Force
    }
}

# Copy shared repository binary assets (never duplicated inside web/)
New-Item -ItemType Directory -Path $assetsDst -Force | Out-Null
foreach ($sub in @("fonts", "icons", "branding")) {
    $src = Join-Path $assetsSrc $sub
    if (-not (Test-Path $src)) {
        throw "Required asset directory missing: $src"
    }
    Copy-Item -Path $src -Destination (Join-Path $assetsDst $sub) -Recurse -Force
}

# Disable Jekyll on GitHub Pages
New-Item -ItemType File -Path (Join-Path $siteDir ".nojekyll") -Force | Out-Null

# Verify critical outputs exist
$required = @(
    "index.html",
    "landing.css",
    "landing.js",
    "sw.js",
    "robots.txt",
    "sitemap.xml",
    "llms.txt",
    "llms-full.txt",
    ".nojekyll",
    "shared/tokens.css",
    "app/index.html",
    "app/app.css",
    "app/app.js",
    "app/markdown.js",
    "app/manifest.webmanifest",
    "assets/fonts/Vazirmatn-Regular.ttf",
    "assets/fonts/Vazirmatn-Bold.ttf",
    "assets/icons/pen.svg",
    "assets/branding/app-icon-512.png",
    "assets/branding/markdown-file-256.png",
    "assets/branding/og-image.png"
)

foreach ($rel in $required) {
    $full = Join-Path $siteDir ($rel -replace "/", "\")
    if (-not (Test-Path $full)) {
        throw "Assembled site is missing required file: $rel"
    }
}

$totalFiles = (Get-ChildItem -Path $siteDir -Recurse -File).Count
Write-Host "Assembled _site/ successfully ($totalFiles files)." -ForegroundColor Green
