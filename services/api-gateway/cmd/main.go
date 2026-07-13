package main

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"backendify-ecosystem/services/api-gateway/internal/db"
	"backendify-ecosystem/services/api-gateway/internal/middleware"
	"backendify-ecosystem/services/api-gateway/internal/router"
	"backendify-ecosystem/services/api-gateway/internal/worker"
	"backendify-ecosystem/services/shared/config"
	"backendify-ecosystem/services/shared/logger"
	"github.com/joho/godotenv"
)

func main() {
	// Load environment variables from .env file
	_ = godotenv.Load()

	// Initialize logger
	log := logger.New("goceg-gateway")
	log.Info("Starting Go-Core Enterprise API Gateway (GoCEG)...")

	// 1. Initialize DB and Redis
	if err := db.InitDB(); err != nil {
		log.Error("Database/Redis initialization failed: %v", err)
		return
	}
	log.Info("Database & Cache initialized successfully.")

	// 2. Start Background Quota Sync Worker
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	worker.StartQuotaSyncWorker(ctx, 30*time.Second)

	// Load config port
	port := config.GetEnv("PORT", "8080")
	log.Info("Loaded configuration. Gateway running on port %s", port)

	// 3. Initialize Gateway Router
	gwRouter := router.NewGatewayRouter(log)

	// 4. Start Background Health Probe (checks /health on all routes every 30s)
	gwRouter.StartHealthProbe(30 * time.Second)

	// 5. Chain Middlewares in reverse execution order (outermost to innermost)
	var handler http.Handler = gwRouter
	handler = middleware.QuotaMiddleware(log, handler)
	handler = middleware.RateLimitMiddleware(log, handler)
	handler = middleware.ScopeEnforcerMiddleware(log, handler)
	handler = middleware.AuthMiddleware(log, handler)
	handler = middleware.SecurityGuardMiddleware(log, handler)
	handler = middleware.LoggingAndTraceIDMiddleware(log, handler)
	handler = middleware.CorsMiddleware(handler)

	// Start server
	serverAddr := fmt.Sprintf(":%s", port)
	log.Info("Gateway HTTP Server listening on %s", serverAddr)
	if err := http.ListenAndServe(serverAddr, handler); err != nil {
		log.Error("Failed to start gateway server: %v", err)
	}
}
