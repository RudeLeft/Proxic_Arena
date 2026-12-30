@echo off
rem Installs Proxic Arena on this computer, or updates it. Docker Desktop
rem must be installed first. It downloads compose.yaml, which says what
rem Docker runs, into your own AppData folder, starts it and opens Arena.
setlocal
rem Windows looks for a program in the current folder first. From Downloads that
rem could be anybody's file with the same name, so work from Windows' own.
cd /d "%SystemRoot%\System32"
title Proxic Arena
set "FOLDER=%LOCALAPPDATA%\ProxicArena"
set "FILE=https://github.com/RudeLeft/Proxic_Arena/releases/latest/download/compose.yaml"
set "PORT=8765"

where docker >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop is not installed yet. Its download page is opening.
  echo Install it, open it once, then double-click this file again.
  start "" "https://www.docker.com/products/docker-desktop/"
  goto :failed
)

docker info >nul 2>nul
if not errorlevel 1 goto :running
echo Starting Docker Desktop. The first time, it may ask you something.
start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set TRIES=0
:waiting
timeout /t 5 /nobreak >nul
docker info >nul 2>nul
if not errorlevel 1 goto :running
set /a TRIES+=1
if %TRIES% lss 60 goto :waiting
echo Docker Desktop did not start. Open it yourself, wait until it says it is
echo running, then double-click this file again.
goto :failed

:running
echo Docker is running.
if not exist "%FOLDER%" mkdir "%FOLDER%"
curl.exe -fsSL --proto =https --proto-redir =https -o "%FOLDER%\compose.new" "%FILE%"
if errorlevel 1 (
  echo The download did not work. Check your internet connection, then
  echo double-click this file again.
  goto :failed
)
move /y "%FOLDER%\compose.new" "%FOLDER%\compose.yaml" >nul

echo Downloading Proxic Arena (about 1.5 GB)...
docker compose --progress quiet -f "%FOLDER%\compose.yaml" pull
if errorlevel 1 goto :docker_failed
echo Starting...
docker compose --progress quiet -f "%FOLDER%\compose.yaml" up -d --wait
if errorlevel 1 goto :docker_failed

rem The setup code is in the log of the "setup" container, which checks its shape.
set "CODE="
for /f "tokens=4" %%c in ('docker compose -f "%FOLDER%\compose.yaml" logs --no-log-prefix setup ^| findstr /b /c:"Your setup code:"') do set "CODE=%%c"

rem This computer's address at home, so the links Arena makes work for others too.
set "HERE=localhost"
for /f %%a in ('powershell -NoProfile -Command "(Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1).IPv4Address.IPAddress"') do set "HERE=%%a"

if defined CODE (
  echo Ready. Opening the setup page in your browser.
  start "" "http://%HERE%:%PORT%/setup#%CODE%"
) else (
  echo Ready. Opening Proxic Arena in your browser.
  start "" "http://%HERE%:%PORT%/"
)
timeout /t 10 >nul
exit /b 0

:docker_failed
echo Docker could not start Proxic Arena. What it said is above.
:failed
echo.
pause
exit /b 1
