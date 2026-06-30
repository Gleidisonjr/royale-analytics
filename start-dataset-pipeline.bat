@echo off
cd /d "C:\Users\dopamine\Desktop\Projetos\Royale Analytics"
echo Iniciando pipeline de dataset local...
echo.
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build postgres collector
echo.
echo Collector ativo em background!
echo.
echo Ver logs:    docker compose logs -f collector
echo Parar:       stop-dataset-pipeline.bat
echo.
pause
