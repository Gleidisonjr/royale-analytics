@echo off
cd /d "C:\Users\dopamine\Desktop\Projetos\Royale Analytics"
echo Parando pipeline de dataset...
docker compose -f docker-compose.yml -f docker-compose.local.yml stop collector postgres
echo Pipeline parado.
pause
