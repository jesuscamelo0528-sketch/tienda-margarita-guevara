@echo off
title Margarita Guevara - Tienda
cd /d "%~dp0"

if not exist node_modules (
  echo Instalando la tienda por primera vez, un momento...
  call npm install
  if errorlevel 1 (
    echo.
    echo Hubo un problema instalando. Verifica que tengas Node.js instalado:
    echo https://nodejs.org
    echo.
    pause
    exit /b 1
  )
)

echo Abriendo la tienda en tu navegador...
start "" http://localhost:3000

call npm start

pause
