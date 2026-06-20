@echo off
:: ============================================================
:: Roda o crawler UMA VEZ e sai (coleta dados da Supercell API)
:: Requer: ROYALE_API_TOKEN no .env
::         PostgreSQL rodando (docker compose up postgres -d)
:: ============================================================
echo === Royale Analytics — Coletor (1 ciclo) ===
echo.

cd /d %~dp0..

:: Carrega .env manualmente para definir variaveis
for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if not "%%A"=="" if not "%%A:~0,1%"=="#" set "%%A=%%B"
)

if "%ROYALE_API_TOKEN%"=="" (
    echo ERRO: ROYALE_API_TOKEN nao definido em .env
    echo Edite o arquivo .env e adicione seu token da API Supercell.
    pause
    exit /b 1
)

echo Iniciando coleta... (pode levar alguns minutos)
echo Logs em: logs\collector_local.log
echo.

set PYTHONPATH=%~dp0..;%~dp0..\collection;%~dp0..\db
set RUN_ONCE=true
set DATABASE_URL=postgresql://royale:royale123@localhost:5432/royale_analytics

python collector\main.py >> logs\collector_local.log 2>&1

if errorlevel 1 (
    echo ERRO na coleta. Veja logs\collector_local.log para detalhes.
) else (
    echo Coleta concluida! Veja logs\collector_local.log para detalhes.
)

pause
