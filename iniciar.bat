@echo off
cd /d "%~dp0"
python -m pip install -q -r requirements.txt
start "" http://localhost:3016
python app.py
pause
