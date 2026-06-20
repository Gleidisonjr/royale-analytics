@echo off
:: ============================================================
:: EXPORTAR banco de dados do Railway para arquivo local
:: Pré-requisito: Railway CLI instalado (npm i -g @railway/cli)
::               e logado (railway login)
:: ============================================================
echo === Royale Analytics - Export Railway DB ===
echo.

:: Verifica se Railway CLI esta instalado
where railway >nul 2>&1
if errorlevel 1 (
    echo ERRO: Railway CLI nao encontrado.
    echo Instale com: npm install -g @railway/cli
    echo Depois execute: railway login
    pause
    exit /b 1
)

:: Nome do arquivo de saida com timestamp
set TIMESTAMP=%date:~6,4%%date:~3,2%%date:~0,2%_%time:~0,2%%time:~3,2%
set TIMESTAMP=%TIMESTAMP: =0%
set OUTFILE=backup_railway_%TIMESTAMP%.dump

echo Exportando banco de dados do Railway...
echo Arquivo de saida: %OUTFILE%
echo (Isso pode levar alguns minutos dependendo do tamanho do banco)
echo.

:: pg_dump em formato custom (comprimido, restauravel com pg_restore)
railway run --service PostgreSQL pg_dump $DATABASE_URL -Fc -f %OUTFILE%

if errorlevel 1 (
    echo.
    echo ERRO ao exportar. Verifique se:
    echo  1. Voce esta logado no Railway CLI (railway login)
    echo  2. O projeto esta vinculado (railway link)
    echo  3. O nome do servico PostgreSQL esta correto
    echo.
    echo Alternativa manual:
    echo  railway variables --service PostgreSQL
    echo  (copie a DATABASE_URL e use pg_dump diretamente)
    pause
    exit /b 1
)

echo.
echo Exportacao concluida: %OUTFILE%
echo.
echo Proximo passo: execute scripts\import-local-db.bat %OUTFILE%
pause
