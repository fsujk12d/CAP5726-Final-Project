@echo off
title Infinity Mirror - Setup and Run
color 0A

echo.
echo  ========================================
echo       INFINITY MIRROR - EASY START
echo  ========================================
echo.

:: Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo  [ERROR] Node.js is not installed!
    echo.
    echo  Please download and install Node.js from:
    echo  https://nodejs.org/
    echo.
    echo  Choose the LTS version, run the installer,
    echo  then run this script again.
    echo.
    pause
    exit /b 1
)

echo  [OK] Node.js found: 
node --version
echo.

:: Check if node_modules exists
if not exist "node_modules\" (
    echo  [SETUP] First time setup - installing dependencies...
    echo  This may take a minute or two...
    echo.
    call npm install
    if %errorlevel% neq 0 (
        echo.
        echo  [ERROR] Installation failed!
        pause
        exit /b 1
    )
    echo.
    echo  [OK] Dependencies installed successfully!
    echo.
)

echo  [START] Launching Infinity Mirror...
echo.
echo  ----------------------------------------
echo  Your browser should open automatically.
echo  If not, go to: http://localhost:5173
echo  ----------------------------------------
echo.
echo  Controls:
echo    WASD  - Move around
echo    Shift - Move faster  
echo    Mouse - Look around
echo.
echo  Press Ctrl+C in this window to stop.
echo  ----------------------------------------
echo.

:: Start the dev server
call npm run dev
