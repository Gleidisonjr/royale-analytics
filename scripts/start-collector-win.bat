@echo off
title Royale Analytics — Collector Local
cd /d "%~dp0.."

echo [Royale] Verificando banco local...
docker exec royaleanalytics-postgres-1 pg_isready -U royale -d royale_analytics >nul 2>&1
if errorlevel 1 (
    echo [Royale] Banco nao esta rodando. Iniciando Docker...
    docker compose up -d postgres
    echo [Royale] Aguardando banco ficar saudavel...
    :wait_db
    docker exec royaleanalytics-postgres-1 pg_isready -U royale -d royale_analytics >nul 2>&1
    if errorlevel 1 (
        timeout /t 3 /nobreak >nul
        goto wait_db
    )
)

echo [Royale] Banco OK. Iniciando coleta continua (CRAWL_DELTA=100000)...
set CRAWL_CONTINUOUS=true
set CRAWL_DELTA=100000
set PYTHONIOENCODING=utf-8
python collector/main.py
