# Start Databases in Docker
Write-Host "Starting Database Containers (Postgres, Redis, MinIO)..." -ForegroundColor Cyan
docker-compose up -d

# Start Go API Gateway
Write-Host "Launching API Gateway (Port 8601)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd services/api-gateway; go run cmd/main.go"

# Start Go Auth API Gateway
Write-Host "Launching Identity Provider API (Port 8600)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd services/identity-provider; go run cmd/api/main.go"

# Start Customer Portal Frontend
Write-Host "Launching Customer Portal (Port 7501)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd apps/customer-portal; npm run dev"

# Start Admin Dashboard Portal
Write-Host "Launching Admin Dashboard Control (Port 7500)..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd apps/admin-dashboard; npm run dev"
