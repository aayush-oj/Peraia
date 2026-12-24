$ErrorActionPreference = "Stop"
Write-Host "Peraia setup - SQLite edition" -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js 18+ is required." }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm is required." }
Write-Host "Installing Expo dependencies..." -ForegroundColor Yellow
npm install
Write-Host "Installing backend dependencies..." -ForegroundColor Yellow
npm --prefix server install
Write-Host "SQLite is file-based; no MongoDB installation or Windows service is required." -ForegroundColor Green
Write-Host "Next: configure .env, run 'npm run server', then run 'npm start' for Expo Go." -ForegroundColor Green
