# CompanyOS — Development Startup Script (PowerShell)
# Run with: .\start.ps1

Write-Host ""
Write-Host "╔══════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║       CompanyOS — Starting Up        ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# Check if backend virtual environment exists
$backendVenv = ".\backend\.venv\Scripts\Activate.ps1"
if (-not (Test-Path $backendVenv)) {
    Write-Host "[Backend] Creating virtual environment..." -ForegroundColor Yellow
    Set-Location backend
    python -m venv .venv
    Set-Location ..
}

# Start Backend
Write-Host "[Backend] Starting FastAPI on http://localhost:8001 ..." -ForegroundColor Green
$backendJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD\backend
    & .\.venv\Scripts\python.exe -m uvicorn src.main:app --reload --port 8001
}

# Wait a moment for backend to spin up
Start-Sleep -Seconds 3

# Check if node_modules exists
if (-not (Test-Path ".\frontend\node_modules")) {
    Write-Host "[Frontend] Installing npm dependencies..." -ForegroundColor Yellow
    Set-Location frontend
    npm install
    Set-Location ..
}

# Start Frontend
Write-Host "[Frontend] Starting Next.js on http://localhost:3000 ..." -ForegroundColor Green
$frontendJob = Start-Job -ScriptBlock {
    Set-Location $using:PWD\frontend
    npm run dev
}

Write-Host ""
Write-Host "✅ CompanyOS is starting up!" -ForegroundColor Green
Write-Host "   Frontend: http://localhost:3000" -ForegroundColor Cyan
Write-Host "   Backend:  http://localhost:8001" -ForegroundColor Cyan
Write-Host "   API Docs: http://localhost:8001/docs" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press Ctrl+C to stop all services." -ForegroundColor Gray
Write-Host ""

# Keep script running and display output
try {
    while ($true) {
        Receive-Job $backendJob -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkGray
        Receive-Job $frontendJob -ErrorAction SilentlyContinue | Write-Host -ForegroundColor DarkGray
        Start-Sleep -Seconds 1
    }
}
finally {
    Write-Host "Stopping services..." -ForegroundColor Yellow
    Stop-Job $backendJob, $frontendJob
    Remove-Job $backendJob, $frontendJob
}
