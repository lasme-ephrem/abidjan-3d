@echo off
rem Abidjan 3D - Edition Ultime : demarre le serveur local, attend qu'il reponde, puis ouvre le navigateur.
setlocal
cd /d "%~dp0"
set "PORT=8052"
set "URL=http://localhost:%PORT%/"
set "TEST=powershell -NoProfile -ExecutionPolicy Bypass -Command"

rem Le serveur tourne deja (lancement precedent) : on ouvre simplement la page.
%TEST% "try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', %PORT%); $c.Close(); exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)

where python >nul 2>nul
if errorlevel 1 (
  echo Python est introuvable sur cet ordinateur.
  echo Installez Python depuis https://www.python.org puis relancez ce fichier.
  pause
  exit /b 1
)

echo Demarrage d'Abidjan 3D - Edition Ultime...
start "Abidjan 3D - Edition Ultime - serveur (fermer cette fenetre pour arreter)" /min python -m http.server %PORT% --bind 127.0.0.1

rem Attend que le serveur reponde (15 secondes au plus) avant d'ouvrir le navigateur.
%TEST% "for ($i = 0; $i -lt 75; $i++) { try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', %PORT%); $c.Close(); exit 0 } catch { Start-Sleep -Milliseconds 200 } }; exit 1"
if errorlevel 1 (
  echo Le serveur local n'a pas demarre. Verifiez que le port %PORT% est libre.
  pause
  exit /b 1
)

start "" "%URL%"
exit /b 0
