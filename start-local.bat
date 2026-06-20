@echo off
:: ============================================================
:: Royale Analytics — Ambiente de Desenvolvimento Local
:: ============================================================
echo === Royale Analytics — Ambiente Local ===
echo.

:: Verifica Docker
docker info >nul 2>&1
if errorlevel 1 (
    echo ERRO: Docker nao esta rodando. Abra o Docker Desktop primeiro.
    pause
    exit /b 1
)

:: Verifica se .env existe
if not exist .env (
    echo AVISO: Arquivo .env nao encontrado.
    echo Copiando .env.example para .env...
    copy .env.example .env
    echo Por favor, edite .env e adicione suas chaves antes de continuar.
    echo Especialmente: ROYALE_API_TOKEN
    notepad .env
    pause
)

:: Sobe PostgreSQL
echo 1. Iniciando PostgreSQL...
docker compose up postgres -d
if errorlevel 1 (
    echo ERRO ao iniciar PostgreSQL.
    pause
    exit /b 1
)

:: Aguarda PostgreSQL
echo 2. Aguardando PostgreSQL ficar pronto...
:WAIT_POSTGRES
docker compose exec postgres pg_isready -U royale -d royale_analytics >nul 2>&1
if errorlevel 1 (
    timeout /t 2 /nobreak >nul
    goto WAIT_POSTGRES
)
echo    PostgreSQL pronto!

:: Verifica se banco tem dados
for /f "tokens=*" %%i in ('docker compose exec -T postgres psql -U royale -d royale_analytics -t -c "SELECT COUNT(*) FROM battles LIMIT 1;" 2^>nul') do set BATTLE_COUNT=%%i
set BATTLE_COUNT=%BATTLE_COUNT: =%
if "%BATTLE_COUNT%"=="" set BATTLE_COUNT=0

if "%BATTLE_COUNT%"=="0" (
    echo.
    echo AVISO: Banco de dados vazio!
    echo Para importar dados do Railway, execute:
    echo   1. scripts\export-railway-db.bat
    echo   2. scripts\import-local-db.bat ^<arquivo.dump^>
    echo.
    echo Continuando sem dados...
    echo.
)

:: Inicia API
echo 3. Iniciando API backend (porta 8002)...
start "Royale API" cmd /k "title Royale API && cd /d %~dp0 && set PYTHONPATH=%~dp0;%~dp0analytics;%~dp0collection && set DISABLE_SCHEDULER=true && cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8002 --reload"

echo 4. Aguardando API iniciar (20s — carregando cache)...
timeout /t 20 /nobreak >nul

:: Inicia Frontend
echo 5. Iniciando Frontend (porta 5173)...
start "Royale Frontend" cmd /k "title Royale Frontend && cd /d %~dp0frontend && npm run dev"

echo.
echo ================================================
echo  Royale Analytics rodando!
echo.
echo  Frontend:  http://localhost:5173
echo  API Docs:  http://localhost:8002/docs
echo  PostgreSQL: localhost:5432 (royale/royale123)
echo.
echo  Para parar: Ctrl+C em cada janela
echo  Para coletar dados: scripts\run-collector-once.bat
echo ================================================
echo.
