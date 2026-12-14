@echo off
REM AIM TV playout: starts the local server and opens the channel in Chrome.
REM Leave the black server window open while streaming.
cd /d "%~dp0.."
start "AIM TV playout server" python playout\serve.py
timeout /t 2 /nobreak >nul
start "" chrome --autoplay-policy=no-user-gesture-required "http://127.0.0.1:8090/playout/#autostart"
