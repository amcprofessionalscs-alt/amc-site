# Trading Journal: one-paste setup for a fresh Windows laptop. Safe to run again (it also updates the app).
# Installs Git + Node.js, downloads the journal, installs it, and puts two icons on your Desktop.
# Your trades are never touched by a re-run: they live in prisma\journal.db and data\, which are not in git.

$ErrorActionPreference = "Stop"

$Repo   = "https://github.com/amcprofessionalscs-alt/amc-site.git"
$Branch = "claude/kind-shannon-9azukv"
$Root   = Join-Path $env:USERPROFILE "TradingJournal"
$App    = Join-Path $Root "trading-journal"

function Refresh-Path {
    $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $user    = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = "$machine;$user"
}
function Have($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Check($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)." } }

Write-Host "`n== 1/5 Windows settings ==" -ForegroundColor Cyan
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force

Write-Host "`n== 2/5 Git and Node.js ==" -ForegroundColor Cyan
if (-not (Have "winget")) {
    throw "winget was not found. Open the Microsoft Store, update 'App Installer', then run this again."
}
Refresh-Path
if (-not (Have "git")) {
    winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements
    Check "Installing Git"
}
if (-not (Have "node")) {
    winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
    Check "Installing Node.js"
}
Refresh-Path
if (-not (Have "git") -or -not (Have "node")) {
    throw "Git or Node.js was just installed but this window can't see it yet. Close PowerShell, open a new one, and paste the setup line again."
}

# A running journal keeps Prisma's engine file open, which makes the update fail with EPERM.
$running = Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like "*TradingJournal*" }
if ($running) {
    throw "The journal is still running. Close the black 'Start Journal' window, then paste the setup line again."
}

Write-Host "`n== 3/5 Downloading the journal ==" -ForegroundColor Cyan
if (Test-Path (Join-Path $Root ".git")) {
    git -C $Root fetch origin $Branch
    Check "git fetch"
    git -C $Root checkout $Branch
    Check "git checkout"
    git -C $Root pull origin $Branch
    Check "git pull"
} else {
    git clone --branch $Branch $Repo $Root
    Check "git clone"
}

Write-Host "`n== 4/5 Installing (takes a few minutes the first time) ==" -ForegroundColor Cyan
Push-Location $App
try {
    npm.cmd install
    Check "npm install"
} finally {
    Pop-Location
}

Write-Host "`n== 5/5 Desktop icons ==" -ForegroundColor Cyan
$desktop = [Environment]::GetFolderPath("Desktop")

$startBat = @'
@echo off
title Trading Journal (close this window to stop)
cd /d "__APP__"
start "" cmd /c "timeout /t 8 /nobreak >nul & start http://127.0.0.1:3100"
npm.cmd run dev
pause
'@
$backupBat = @'
@echo off
powershell -NoProfile -Command "$app='__APP__'; $d=Join-Path $env:USERPROFILE ('Documents\TradingJournalBackups\'+(Get-Date -Format 'yyyy-MM-dd_HHmm')); New-Item -ItemType Directory -Force $d | Out-Null; Copy-Item (Join-Path $app 'prisma\journal.db') $d -ErrorAction SilentlyContinue; Copy-Item (Join-Path $app 'data\screenshots') $d -Recurse -ErrorAction SilentlyContinue; Write-Host ('Backed up to ' + $d)"
pause
'@
Set-Content -Path (Join-Path $desktop "Start Journal.bat")  -Value ($startBat.Replace("__APP__", $App)  -replace "`r?`n", "`r`n") -Encoding ASCII
Set-Content -Path (Join-Path $desktop "Backup Journal.bat") -Value ($backupBat.Replace("__APP__", $App) -replace "`r?`n", "`r`n") -Encoding ASCII

Write-Host "`nDone." -ForegroundColor Green
Write-Host "  Journal folder : $App"
Write-Host "  Double-click 'Start Journal' on your Desktop to use it (opens http://127.0.0.1:3100)."
Write-Host "  Double-click 'Backup Journal' now and then to copy your trades to Documents\TradingJournalBackups."

$answer = Read-Host "`nAlso install Claude Code (to ask for changes to the journal)? (y/n)"
if ($answer -match '^[Yy]') {
    try {
        Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
        Write-Host "Claude Code installed. Open a new PowerShell, 'cd' to the journal folder above, and run: claude"
    } catch {
        Write-Host "Claude Code install didn't finish: $($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host "See code.claude.com/docs for the current Windows install steps."
    }
}
