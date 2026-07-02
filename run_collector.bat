@echo off
cd /d "C:\Users\dopamine\Desktop\Projetos\Royale Analytics"

set PYTHONPATH=C:\Users\dopamine\Desktop\Projetos\Royale Analytics;C:\Users\dopamine\Desktop\Projetos\Royale Analytics\collection
set RUN_ONCE=true

echo [%date% %time%] Iniciando coleta...
python collector\main.py >> logs\collector_local.log 2>&1
echo [%date% %time%] Coleta finalizada.

:: Hiberna o PC após a coleta (descomente a linha abaixo quando quiser ativar)
:: shutdown /h
