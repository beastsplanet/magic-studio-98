param(
  [string]$RepoUrl = "",
  [string]$Message = "Update Magic Studio 98"
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "1/4 Checking 48 animation variants..." -ForegroundColor Cyan
node tools/bake.mjs --check
if ($LASTEXITCODE -ne 0) { throw "bake.mjs --check failed" }

Write-Host "2/4 Checking git remote..." -ForegroundColor Cyan
if ($RepoUrl) {
  $existing = git remote get-url origin 2>$null
  if ($LASTEXITCODE -eq 0 -and $existing) {
    git remote set-url origin $RepoUrl
  } else {
    git remote add origin $RepoUrl
  }
}

Write-Host "3/4 Staging & committing changes..." -ForegroundColor Cyan
git add .
$pending = git status --porcelain
if ($pending) {
  git commit -m $Message
  if ($LASTEXITCODE -ne 0) { throw "git commit failed" }
} else {
  Write-Host "Working tree already clean." -ForegroundColor Yellow
}

Write-Host "4/4 Pushing main to GitHub..." -ForegroundColor Cyan
$remote = git remote get-url origin 2>$null
if (-not $remote) {
  throw "No git remote 'origin' set. Run with -RepoUrl 'https://github.com/<USERNAME>/magic-studio-98.git'"
}
git push -u origin main
if ($LASTEXITCODE -ne 0) { throw "git push failed" }

Write-Host "Done! GitHub Actions will deploy Pages automatically." -ForegroundColor Green
