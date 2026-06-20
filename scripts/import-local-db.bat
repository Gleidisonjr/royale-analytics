@echo off
:: ============================================================
:: IMPORTAR dump do Railway para PostgreSQL local (Docker)
:: Uso: import-local-db.bat <arquivo.dump>
:: ============================================================
echo === Royale Analytics - Import DB Local ===
echo.

set DUMPFILE=%1
if "%DUMPFILE%"=="" (
    echo Uso: import-local-db.bat ^<arquivo.dump^>
    echo Exemplo: import-local-db.bat backup_railway_20260620_1200.dump
    pause
    exit /b 1
)

if not exist "%DUMPFILE%" (
    echo ERRO: Arquivo nao encontrado: %DUMPFILE%
    pause
    exit /b 1
)

:: Sobe apenas o PostgreSQL local
echo 1. Iniciando PostgreSQL local via Docker...
docker compose up postgres -d
if errorlevel 1 (
    echo ERRO: Docker nao esta rodando. Abra o Docker Desktop primeiro.
    pause
    exit /b 1
)

echo 2. Aguardando PostgreSQL ficar pronto (15s)...
timeout /t 15 /nobreak > nul

:: Descobre o nome do container postgres
for /f "tokens=*" %%i in ('docker compose ps -q postgres') do set CONTAINER=%%i
if "%CONTAINER%"=="" (
    echo ERRO: Container postgres nao encontrado.
    pause
    exit /b 1
)

echo 3. Copiando arquivo para o container...
docker cp "%DUMPFILE%" %CONTAINER%:/tmp/restore.dump

echo 4. Restaurando banco de dados...
echo (Isso pode levar alguns minutos)
docker exec %CONTAINER% pg_restore -U royale -d royale_analytics --clean --if-exists -v /tmp/restore.dump

if errorlevel 1 (
    echo.
    echo AVISO: Alguns erros acima podem ser normais (objetos que nao existiam ainda).
    echo Verifique se os dados foram importados com:
    echo   docker exec %CONTAINER% psql -U royale -d royale_analytics -c "SELECT COUNT(*) FROM battles;"
)

echo.
echo Importacao concluida!
echo.
echo Para verificar: docker exec %CONTAINER% psql -U royale -d royale_analytics -c "SELECT COUNT(*) FROM battles;"
echo Para iniciar o projeto: start-local.bat
echo.
pause
