@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not on PATH.
  echo Download Node.js LTS from https://nodejs.org/
  pause
  exit /b 1
)
if not exist ".env" (
  if exist ".env.example" copy /Y ".env.example" ".env" >nul
)
if not exist "node_modules\vite" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo npm install failed. Check your internet connection and Node.js version.
    pause
    exit /b 1
  )
)
echo.
echo Backend should be running in Docker at http://localhost:8000
echo Open http://localhost:5173 in your browser when Vite reports READY.
call npm run dev
endlocal
