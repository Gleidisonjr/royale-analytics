# Setup — Windows (PowerShell)
# Uso: .\scripts\setup.ps1 [-SkipNode] [-UseSample]

param(
    [switch]$SkipNode,
    [switch]$UseSample
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "== Royale Analytics setup ==" -ForegroundColor Cyan

if (-not (Test-Path ".venv")) {
    Write-Host "Criando venv..."
    python -m venv .venv
}
& .\.venv\Scripts\Activate.ps1
pip install -q -r requirements.txt
pip install -q -r requirements-dev.txt

if (-not $SkipNode) {
    Push-Location frontend
    if (-not (Test-Path "node_modules")) {
        Write-Host "npm install..."
        npm install
    }
    Pop-Location
}

if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Copy-Item .env.example .env
    Write-Host "Criado .env — preencha ROYALE_API_TOKEN para crawler/player live." -ForegroundColor Yellow
}

$useSampleMode = $UseSample -or -not (Test-Path "data/raw/battles.ndjson")
if ($useSampleMode -and (Test-Path "data/sample/battles_sample.ndjson")) {
    $line = "ROYALE_BATTLES_PATH=data/sample/battles_sample.ndjson"
    if (Test-Path ".env") {
        $content = Get-Content .env -Raw
        if ($content -notmatch "ROYALE_BATTLES_PATH") {
            Add-Content .env "`n$line"
        }
    }
    Write-Host "Modo sample ativo: data/sample/battles_sample.ndjson" -ForegroundColor Green
}

Write-Host "`nPronto. Comandos:" -ForegroundColor Green
Write-Host "  API:       cd backend; uvicorn app.main:app --reload --port 8000"
Write-Host "  Frontend:  cd frontend; npm run dev"
Write-Host "  Testes:    pytest tests/ -q"
