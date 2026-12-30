@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 (
 echo Please install Node.js 24 LTS or newer and try again.
 pause
 exit /b 1
)
if not exist node_modules\express\package.json call npm ci
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:3000"
node server.js
pause
