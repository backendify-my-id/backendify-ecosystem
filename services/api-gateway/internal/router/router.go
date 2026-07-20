package router

import (
	"encoding/json"
	"fmt"
	"io"
	"math/rand"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
	"sync"
	"time"

	"backendify-ecosystem/services/api-gateway/internal/db"
	"backendify-ecosystem/services/api-gateway/internal/models"
	"backendify-ecosystem/services/shared/logger"

	"github.com/google/uuid"
	"github.com/hashicorp/consul/api"
)

type CircuitState string

const (
	StateClosed   CircuitState = "CLOSED"
	StateOpen     CircuitState = "OPEN"
	StateHalfOpen CircuitState = "HALF-OPEN"
)

type RouteConfig struct {
	Prefix       string
	Target       string
	ServiceName  string // Consul service name lookup
	CanaryTarget string
	CanaryWeight int // 0 to 100 percentage of traffic to CanaryTarget
}

type CircuitBreaker struct {
	state           CircuitState
	failureCount    int
	successCount    int
	lastStateChange time.Time
	mu              sync.RWMutex
}

type GatewayRouter struct {
	log             *logger.Logger
	routes          []RouteConfig
	circuitBreakers map[string]*CircuitBreaker
	consulClient    *api.Client
	mu              sync.RWMutex
}

func NewGatewayRouter(log *logger.Logger) *GatewayRouter {
	// Setup Consul Client (optional/dynamic integration)
	consulConfig := api.DefaultConfig()
	consulConfig.Address = "127.0.0.1:8500" // Standard consul address
	cClient, err := api.NewClient(consulConfig)
	if err != nil {
		log.Warn("Failed to initialize Consul API Client: %v. Dynamic discovery disabled.", err)
	}

	gr := &GatewayRouter{
		log:             log,
		consulClient:    cClient,
		routes:          []RouteConfig{},
		circuitBreakers: make(map[string]*CircuitBreaker),
	}

	gr.LoadRoutes()

	return gr
}

func (gr *GatewayRouter) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// Handle Global CORS Preflight requests for browser-side testing
	origin := r.Header.Get("Origin")
	if origin != "" {
		w.Header().Set("Access-Control-Allow-Origin", origin)
	} else {
		w.Header().Set("Access-Control-Allow-Origin", "*")
	}
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key, X-Trace-ID")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")

	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Route Gateway Admin APIs
	if strings.HasPrefix(r.URL.Path, "/api/gateway/") {
		role := r.Header.Get("X-Consumer-Role")
		if role != "admin" {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusForbidden)
			w.Write([]byte(`{"error": "Forbidden: Admin access required"}`))
			return
		}

		if r.URL.Path == "/api/gateway/circuit-breakers" && r.Method == http.MethodGet {
			gr.handleGetCircuitBreakers(w, r)
			return
		}
		if r.URL.Path == "/api/gateway/routes" {
			if r.Method == http.MethodGet {
				gr.handleGetRoutes(w, r)
				return
			}
			if r.Method == http.MethodPost {
				gr.handlePostRoute(w, r)
				return
			}
			if r.Method == http.MethodDelete {
				gr.handleDeleteRoute(w, r)
				return
			}
		}
		if r.URL.Path == "/api/gateway/firewall" {
			if r.Method == http.MethodGet {
				gr.handleGetFirewall(w, r)
				return
			}
			if r.Method == http.MethodPost {
				gr.handlePostFirewall(w, r)
				return
			}
			if r.Method == http.MethodDelete {
				gr.handleDeleteFirewall(w, r)
				return
			}
		}
		if r.URL.Path == "/api/gateway/consumers" {
			if r.Method == http.MethodGet {
				gr.handleGetConsumers(w, r)
				return
			}
			if r.Method == http.MethodPost {
				gr.handlePostConsumer(w, r)
				return
			}
			if r.Method == http.MethodDelete {
				gr.handleDeleteConsumer(w, r)
				return
			}
		}
		if r.URL.Path == "/api/gateway/keys" {
			if r.Method == http.MethodPost {
				gr.handlePostAPIKey(w, r)
				return
			}
			if r.Method == http.MethodDelete {
				gr.handleDeleteAPIKey(w, r)
				return
			}
		}
		if r.URL.Path == "/api/gateway/usage" && r.Method == http.MethodGet {
			gr.handleGetConsumerUsage(w, r)
			return
		}
		if r.URL.Path == "/api/gateway/transactions" && r.Method == http.MethodGet {
			gr.handleGetTransactions(w, r)
			return
		}
		if r.URL.Path == "/api/gateway/storage/objects" && (r.Method == http.MethodGet || r.Method == http.MethodDelete) {
			gr.handleGetStorageObjects(w, r)
			return
		}
	}

	// Route Developer Portal UI & API endpoints
	if strings.HasPrefix(r.URL.Path, "/portal") {
		gr.handlePortal(w, r)
		return
	}

	// Match and Proxy Route
	gr.mu.RLock()
	routes := make([]RouteConfig, len(gr.routes))
	copy(routes, gr.routes)
	gr.mu.RUnlock()

	for _, route := range routes {
		if strings.HasPrefix(r.URL.Path, route.Prefix) {
			gr.proxyRequest(w, r, route)
			return
		}
	}

	// Route not found fallback
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusNotFound)
	w.Write([]byte(`{"error": "route not found in API gateway"}`))
}

func (gr *GatewayRouter) proxyRequest(w http.ResponseWriter, r *http.Request, route RouteConfig) {
	gr.mu.RLock()
	cb, exists := gr.circuitBreakers[route.Prefix]
	gr.mu.RUnlock()

	if !exists || cb == nil {
		gr.mu.Lock()
		cb, exists = gr.circuitBreakers[route.Prefix]
		if !exists || cb == nil {
			cb = &CircuitBreaker{
				state:           StateClosed,
				lastStateChange: time.Now(),
			}
			gr.circuitBreakers[route.Prefix] = cb
		}
		gr.mu.Unlock()
	}

	// 1. Evaluate Circuit Breaker State
	cb.mu.Lock()
	if cb.state == StateOpen {
		if time.Since(cb.lastStateChange) > 10*time.Second {
			cb.state = StateHalfOpen
			cb.lastStateChange = time.Now()
			gr.log.Info("Circuit breaker for prefix %s transitioned to HALF-OPEN.", route.Prefix)
		} else {
			cb.mu.Unlock()
			gr.log.Warn("Circuit breaker BLOCKED request to prefix: %s (State: OPEN)", route.Prefix)
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusServiceUnavailable)
			w.Write([]byte(`{"error": "Service temporarily unavailable. Circuit breaker is open."}`))
			return
		}
	}
	cb.mu.Unlock()

	// 2. Determine downstream host (Consul dynamic discovery or static fallback)
	targetHost := route.Target
	if gr.consulClient != nil && route.ServiceName != "" {
		services, _, err := gr.consulClient.Catalog().Service(route.ServiceName, "", nil)
		if err == nil && len(services) > 0 {
			// Basic load balancing: select random instance
			idx := rand.Intn(len(services))
			inst := services[idx]
			targetHost = fmt.Sprintf("http://%s:%d", inst.Address, inst.ServicePort)
		}
	}

	// 3. Evaluate Canary Traffic Splitting
	if route.CanaryTarget != "" && route.CanaryWeight > 0 {
		if rand.Intn(100) < route.CanaryWeight {
			targetHost = route.CanaryTarget
			gr.log.Info("[Canary split] Routing request to canary target: %s", targetHost)
		}
	}

	targetURL, err := url.Parse(targetHost)
	if err != nil {
		gr.log.Error("Invalid target URL resolved: %v", err)
		http.Error(w, "Bad Gateway", http.StatusBadGateway)
		return
	}

	// 4. Reverse Proxying
	proxy := httputil.NewSingleHostReverseProxy(targetURL)

	originalDirector := proxy.Director
	proxy.Director = func(req *http.Request) {
		originalDirector(req)
		if route.Prefix == "/api/auth" {
			if strings.HasPrefix(req.URL.Path, "/api/auth/api") {
				req.URL.Path = strings.Replace(req.URL.Path, "/api/auth/api", "/api", 1)
			} else if strings.HasPrefix(req.URL.Path, "/api/auth/ws") {
				req.URL.Path = strings.Replace(req.URL.Path, "/api/auth/ws", "/ws", 1)
			} else if strings.HasPrefix(req.URL.Path, "/api/auth/oauth") {
				req.URL.Path = strings.Replace(req.URL.Path, "/api/auth/oauth", "/oauth", 1)
			} else if strings.HasPrefix(req.URL.Path, "/api/auth/.well-known") {
				req.URL.Path = strings.Replace(req.URL.Path, "/api/auth/.well-known", "/.well-known", 1)
			} else {
				req.URL.Path = strings.Replace(req.URL.Path, "/api/auth", "/api", 1)
			}
		}
		if route.Prefix == "/api/whatsapp" {
			req.URL.Path = strings.Replace(req.URL.Path, "/api/whatsapp", "", 1)
		}
	}

	// Adjust Response (Response Transformation)
	proxy.ModifyResponse = func(resp *http.Response) error {
		// Clean up duplicate CORS headers from downstream
		resp.Header.Del("Access-Control-Allow-Origin")
		resp.Header.Del("Access-Control-Allow-Headers")
		resp.Header.Del("Access-Control-Allow-Methods")
		resp.Header.Del("Access-Control-Allow-Credentials")

		// Strip internal headers from reaching the client
		resp.Header.Del("X-Consumer-ID")
		resp.Header.Del("X-Consumer-Tier")
		resp.Header.Del("X-Consumer-Role")

		// Inject HTTP Security Headers
		resp.Header.Set("X-Content-Type-Options", "nosniff")
		resp.Header.Set("X-Frame-Options", "DENY")
		resp.Header.Set("X-XSS-Protection", "1; mode=block")

		// Inject CSP only for HTML pages to avoid breaking browser media viewer inline styles for raw assets
		cType := resp.Header.Get("Content-Type")
		if strings.Contains(strings.ToLower(cType), "text/html") {
			resp.Header.Set("Content-Security-Policy", "default-src 'self'")
		}

		// Circuit Breaker: Track request successes
		cb.mu.Lock()
		if resp.StatusCode >= 200 && resp.StatusCode < 500 {
			cb.successCount++
			if cb.state == StateHalfOpen {
				cb.state = StateClosed
				cb.failureCount = 0
				cb.lastStateChange = time.Now()
				gr.log.Info("Circuit breaker for prefix %s recovered to CLOSED.", route.Prefix)
			}
		} else if resp.StatusCode >= 500 {
			// Count 5xx server errors as proxy failures
			cb.failureCount++
			gr.evaluateCircuitBreakerFailure(route.Prefix, cb)
		}
		cb.mu.Unlock()

		return nil
	}

	// Error Handler in case target server is down
	proxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, e error) {
		gr.log.Error("Proxy forwarding error for prefix %s: %v", route.Prefix, e)

		// Circuit Breaker: Track failures
		cb.mu.Lock()
		cb.failureCount++
		gr.evaluateCircuitBreakerFailure(route.Prefix, cb)
		cb.mu.Unlock()

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusServiceUnavailable)
		w.Write([]byte(`{"error": "Failed to reach downstream microservice"}`))
	}

	proxy.ServeHTTP(w, r)
}

func (gr *GatewayRouter) evaluateCircuitBreakerFailure(prefix string, cb *CircuitBreaker) {
	totalRequests := cb.successCount + cb.failureCount
	// Open circuit if we have at least 5 requests and more than 50% fail
	if totalRequests >= 5 && float64(cb.failureCount)/float64(totalRequests) > 0.5 {
		if cb.state != StateOpen {
			cb.state = StateOpen
			cb.lastStateChange = time.Now()
			gr.log.Error("CRITICAL: Circuit breaker for prefix %s transitioned to OPEN due to high failure rate.", prefix)
		}
	}
}

// -------------------------------------------------------------
// BACKGROUND HEALTH PROBE
// -------------------------------------------------------------

// StartHealthProbe launches a goroutine that periodically sends GET /health
// to every registered backend target. Results update circuit breaker counters
// so the circuit state is always fresh even without real user traffic.
func (gr *GatewayRouter) StartHealthProbe(interval time.Duration) {
	go func() {
		client := &http.Client{Timeout: 5 * time.Second}
		ticker := time.NewTicker(interval)
		defer ticker.Stop()

		gr.log.Info("[HealthProbe] Background health probe started (interval: %s)", interval)

		for range ticker.C {
			gr.mu.RLock()
			routes := make([]RouteConfig, len(gr.routes))
			copy(routes, gr.routes)
			gr.mu.RUnlock()

			for _, route := range routes {
				route := route // capture loop var for goroutine

				go func() {
					healthURL := strings.TrimRight(route.Target, "/") + "/health"
					resp, err := client.Get(healthURL)

					// Retrieve or create circuit breaker for this route
					gr.mu.RLock()
					cb, exists := gr.circuitBreakers[route.Prefix]
					gr.mu.RUnlock()

					if !exists || cb == nil {
						gr.mu.Lock()
						cb, exists = gr.circuitBreakers[route.Prefix]
						if !exists || cb == nil {
							cb = &CircuitBreaker{
								state:           StateClosed,
								lastStateChange: time.Now(),
							}
							gr.circuitBreakers[route.Prefix] = cb
						}
						gr.mu.Unlock()
					}

					cb.mu.Lock()
					defer cb.mu.Unlock()

					if err != nil || (resp != nil && resp.StatusCode >= 500) {
						// Health check failed
						cb.failureCount++
						gr.log.Warn("[HealthProbe] %s → %s UNHEALTHY (failure #%d)", route.Prefix, healthURL, cb.failureCount)
						gr.evaluateCircuitBreakerFailure(route.Prefix, cb)
					} else {
						// Health check passed
						cb.successCount++
						if cb.state == StateHalfOpen {
							cb.state = StateClosed
							cb.failureCount = 0
							cb.lastStateChange = time.Now()
							gr.log.Info("[HealthProbe] %s recovered → CLOSED", route.Prefix)
						} else if cb.state == StateOpen {
							// Transition to HALF-OPEN for next probe cycle
							cb.state = StateHalfOpen
							cb.lastStateChange = time.Now()
							gr.log.Info("[HealthProbe] %s transitioning → HALF-OPEN", route.Prefix)
						}
					}

					if resp != nil {
						resp.Body.Close()
					}
				}()
			}
		}
	}()
}

// -------------------------------------------------------------
// CONTROL PLANE: Developer Portal API & UI
// -------------------------------------------------------------

func (gr *GatewayRouter) handlePortal(w http.ResponseWriter, r *http.Request) {
	// Enable CORS for Portal dashboard API
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Headers", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS, DELETE")
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Route Handlers
	switch {
	case r.URL.Path == "/portal" || r.URL.Path == "/portal/":
		gr.servePortalUI(w, r)
	case r.URL.Path == "/portal/register" && r.Method == http.MethodPost:
		gr.handleRegisterDeveloper(w, r)
	case r.URL.Path == "/portal/keys" && r.Method == http.MethodPost:
		gr.handleGenerateAPIKey(w, r)
	case r.URL.Path == "/portal/keys/revoke" && r.Method == http.MethodPost:
		gr.handleRevokeAPIKey(w, r)
	case r.URL.Path == "/portal/keys/rotate" && r.Method == http.MethodPost:
		gr.handleRotateAPIKey(w, r)
	case r.URL.Path == "/portal/usage" && r.Method == http.MethodGet:
		gr.handleGetUsage(w, r)
	case r.URL.Path == "/portal/catalog" && r.Method == http.MethodGet:
		gr.serveAPICatalog(w, r)
	default:
		w.WriteHeader(http.StatusNotFound)
		w.Write([]byte(`{"error": "Portal page or API not found"}`))
	}
}

func (gr *GatewayRouter) handleRegisterDeveloper(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID    string `json:"id"`
		Email string `json:"email"`
		Tier  string `json:"tier"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Email == "" {
		http.Error(w, `{"error": "Invalid request body"}`, http.StatusBadRequest)
		return
	}

	if body.Tier == "" {
		body.Tier = "free"
	}

	consumer := models.Consumer{
		Email: body.Email,
		Tier:  body.Tier,
	}
	if body.ID != "" {
		consumer.ID = body.ID
	}

	var existing models.Consumer
	err := db.DB.Where("email = ?", body.Email).First(&existing).Error
	if err == nil {
		// Update existing tier
		existing.Tier = body.Tier
		if body.ID != "" && existing.ID != body.ID {
			db.DB.Model(&existing).Update("id", body.ID)
			existing.ID = body.ID
		}
		db.DB.Save(&existing)

		// Sync keys to Redis
		var keys []models.APIKey
		db.DB.Where("consumer_id = ? AND is_active = ?", existing.ID, true).Find(&keys)
		for _, k := range keys {
			db.SyncAPIKeyToRedis(k.Key, existing.ID, existing.Tier, k.Scopes, true)
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"message":  "Subscription tier updated successfully",
			"consumer": existing,
		})
		return
	}

	if err := db.DB.Create(&consumer).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(map[string]interface{}{
		"message":  "Developer profile registered successfully",
		"consumer": consumer,
	})
}

func (gr *GatewayRouter) handleGenerateAPIKey(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email  string `json:"email"`
		Scopes string `json:"scopes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Email == "" {
		http.Error(w, `{"error": "Invalid request body"}`, http.StatusBadRequest)
		return
	}

	var consumer models.Consumer
	if err := db.DB.First(&consumer, "email = ?", body.Email).Error; err != nil {
		w.WriteHeader(http.StatusNotFound)
		w.Write([]byte(`{"error": "Developer email not found. Please register first."}`))
		return
	}

	if body.Scopes == "" {
		body.Scopes = "*"
	}

	// Generate clean unique X-API-Key key
	keyString := "bk_" + strings.ReplaceAll(uuid.New().String(), "-", "")
	apiKey := models.APIKey{
		Key:        keyString,
		ConsumerID: consumer.ID,
		IsActive:   true,
		Scopes:     body.Scopes,
	}

	if err := db.DB.Create(&apiKey).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Failed to create API key record"}`))
		return
	}

	// Sync to Redis cache
	db.SyncAPIKeyToRedis(keyString, consumer.ID, consumer.Tier, body.Scopes, true)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"message": "API Key generated successfully. Save this key somewhere secure, it won't be shown again.",
		"key":     keyString,
	})
}

func (gr *GatewayRouter) handleRevokeAPIKey(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Key   string `json:"key"`
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, `{"error": "Invalid request body"}`, http.StatusBadRequest)
		return
	}

	var apiKey models.APIKey
	if body.Key != "" {
		if err := db.DB.First(&apiKey, "key = ? AND is_active = ?", body.Key, true).Error; err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "API Key not found"}`))
			return
		}
	} else if body.Email != "" {
		var consumer models.Consumer
		if err := db.DB.First(&consumer, "email = ?", body.Email).Error; err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "Developer email not found"}`))
			return
		}
		if err := db.DB.First(&apiKey, "consumer_id = ? AND is_active = ?", consumer.ID, true).Error; err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "No active API Key found for this developer"}`))
			return
		}
	} else {
		http.Error(w, `{"error": "Key or Email is required"}`, http.StatusBadRequest)
		return
	}

	apiKey.IsActive = false
	db.DB.Save(&apiKey)

	// Remove from Redis Cache
	db.SyncAPIKeyToRedis(apiKey.Key, "", "", "", false)

	w.Header().Set("Content-Type", "application/json")
	w.Write([]byte(`{"message": "API Key successfully revoked"}`))
}

func (gr *GatewayRouter) handleRotateAPIKey(w http.ResponseWriter, r *http.Request) {
	var body struct {
		OldKey string `json:"old_key"`
		Email  string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		http.Error(w, `{"error": "Invalid request body"}`, http.StatusBadRequest)
		return
	}

	var oldKeyRecord models.APIKey
	var consumer models.Consumer

	if body.OldKey != "" {
		if err := db.DB.First(&oldKeyRecord, "key = ? AND is_active = ?", body.OldKey, true).Error; err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "Active old API Key not found"}`))
			return
		}
		db.DB.First(&consumer, "id = ?", oldKeyRecord.ConsumerID)
	} else if body.Email != "" {
		if err := db.DB.First(&consumer, "email = ?", body.Email).Error; err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "Developer email not found"}`))
			return
		}
		if err := db.DB.First(&oldKeyRecord, "consumer_id = ? AND is_active = ?", consumer.ID, true).Error; err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "No active old API Key found for this developer"}`))
			return
		}
	} else {
		http.Error(w, `{"error": "OldKey or Email is required"}`, http.StatusBadRequest)
		return
	}

	// Revoke old key
	oldKeyRecord.IsActive = false
	db.DB.Save(&oldKeyRecord)
	db.SyncAPIKeyToRedis(oldKeyRecord.Key, "", "", "", false)

	// Create new key preserving old scopes
	newKeyString := "bk_" + strings.ReplaceAll(uuid.New().String(), "-", "")
	newKeyRecord := models.APIKey{
		Key:        newKeyString,
		ConsumerID: oldKeyRecord.ConsumerID,
		IsActive:   true,
		Scopes:     oldKeyRecord.Scopes,
	}
	db.DB.Create(&newKeyRecord)
	db.SyncAPIKeyToRedis(newKeyString, consumer.ID, consumer.Tier, oldKeyRecord.Scopes, true)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"message": "API Key rotated successfully.",
		"new_key": newKeyString,
	})
}

func (gr *GatewayRouter) handleGetUsage(w http.ResponseWriter, r *http.Request) {
	email := r.URL.Query().Get("email")
	if email == "" {
		http.Error(w, `{"error": "Missing developer email query parameter"}`, http.StatusBadRequest)
		return
	}

	var consumer models.Consumer
	if err := db.DB.First(&consumer, "email = ?", email).Error; err != nil {
		w.WriteHeader(http.StatusNotFound)
		w.Write([]byte(`{"error": "Developer profile not found"}`))
		return
	}

	var usageHits []models.UsageHit
	db.DB.Where("consumer_id = ?", consumer.ID).Order("month_year desc").Find(&usageHits)

	// Retrieve active live counter from Redis as well
	monthYear := time.Now().Format("01_2006")
	var liveHits int64 = 0
	if db.Redis != nil {
		liveVal, _ := db.Redis.Get(r.Context(), fmt.Sprintf("quota:%s:%s", consumer.ID, monthYear)).Int64()
		liveHits = liveVal
	}

	// Check for active keys
	var activeKeys []models.APIKey
	db.DB.Where("consumer_id = ? AND is_active = ?", consumer.ID, true).Find(&activeKeys)

	var maskedKeys []string
	for _, k := range activeKeys {
		if len(k.Key) > 10 {
			maskedKeys = append(maskedKeys, k.Key[0:6]+"..."+k.Key[len(k.Key)-4:])
		} else {
			maskedKeys = append(maskedKeys, "bk_...")
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"email":              email,
		"tier":               consumer.Tier,
		"current_month":      monthYear,
		"current_month_hits": liveHits,
		"history":            usageHits,
		"has_active_key":     len(activeKeys) > 0,
		"masked_keys":        maskedKeys,
	})
}

func (gr *GatewayRouter) serveAPICatalog(w http.ResponseWriter, r *http.Request) {
	// Serve OpenAPI Spec JSON catalog
	catalog := map[string]interface{}{
		"openapi": "3.0.0",
		"info": map[string]string{
			"title":       "Backendify Enterprise API Catalog",
			"description": "API Gateway Developer Catalog. Authorize via X-API-Key.",
			"version":     "1.0.0",
		},
		"paths": map[string]interface{}{
			"/api/auth/profile": map[string]interface{}{
				"get": map[string]interface{}{
					"summary":     "Get User Profile Details",
					"description": "Retrieve information for the currently authenticated session user.",
					"security": []map[string][]string{
						{"ApiKeyAuth": {}},
					},
					"responses": map[string]interface{}{
						"200": map[string]string{"description": "Success"},
						"401": map[string]string{"description": "Unauthorized"},
					},
				},
			},
			"/api/payment/orders": map[string]interface{}{
				"post": map[string]interface{}{
					"summary": "Create Order Purchase Transaction",
					"security": []map[string][]string{
						{"ApiKeyAuth": {}},
					},
					"responses": map[string]interface{}{
						"201": map[string]string{"description": "Order Created"},
					},
				},
			},
			"/api/whatsapp/send": map[string]interface{}{
				"post": map[string]interface{}{
					"summary":     "Send WhatsApp Message",
					"description": "Send a text message to a WhatsApp number using the user's connected WhatsApp device session.",
					"security": []map[string][]string{
						{"ApiKeyAuth": {}},
					},
					"requestBody": map[string]interface{}{
						"required": true,
						"content": map[string]interface{}{
							"application/json": map[string]interface{}{
								"schema": map[string]interface{}{
									"type": "object",
									"required": []string{"phone", "message"},
									"properties": map[string]interface{}{
										"phone": map[string]interface{}{
											"type":        "string",
											"description": "Recipient phone number (e.g., 628123456789 or in JID format)",
										},
										"message": map[string]interface{}{
											"type":        "string",
											"description": "Text message content to send",
										},
									},
								},
							},
						},
					},
					"responses": map[string]interface{}{
						"200": map[string]string{"description": "Message dispatched successfully"},
						"400": map[string]string{"description": "Invalid input parameters"},
						"401": map[string]string{"description": "Unauthorized key"},
						"404": map[string]string{"description": "No WhatsApp session linked to account"},
					},
				},
			},
		},
		"components": map[string]interface{}{
			"securitySchemes": map[string]interface{}{
				"ApiKeyAuth": map[string]string{
					"type": "apiKey",
					"in":   "header",
					"name": "X-API-Key",
				},
			},
		},
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(catalog)
}

func (gr *GatewayRouter) servePortalUI(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/html")

	// Create an embedded dashboard UI
	const uiTemplate = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>GoCEG Developer Management Portal</title>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&display=swap" rel="stylesheet">
    <style>
        :root {
            --bg-color: #0d0f14;
            --card-color: rgba(22, 28, 45, 0.4);
            --border-color: rgba(255, 255, 255, 0.08);
            --text-color: #e2e8f0;
            --primary-color: #3b82f6;
            --accent-color: #10b981;
            --warning-color: #f59e0b;
        }
        * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
        }
        body {
            font-family: 'Outfit', sans-serif;
            background-color: var(--bg-color);
            color: var(--text-color);
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            overflow-x: hidden;
            background-image: radial-gradient(circle at 10% 20%, rgba(59, 130, 246, 0.05) 0%, transparent 40%),
                              radial-gradient(circle at 90% 80%, rgba(16, 185, 129, 0.04) 0%, transparent 40%);
        }
        header {
            padding: 1.5rem 2rem;
            border-b: 1px solid var(--border-color);
            display: flex;
            justify-content: space-between;
            align-items: center;
            backdrop-filter: blur(10px);
            position: sticky;
            top: 0;
            z-index: 100;
            background: rgba(13, 15, 20, 0.8);
        }
        .logo {
            font-size: 1.5rem;
            font-weight: 800;
            background: linear-gradient(135deg, var(--primary-color) 0%, var(--accent-color) 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            letter-spacing: -1px;
        }
        .container {
            max-width: 1200px;
            width: 100%;
            margin: 2rem auto;
            padding: 0 1.5rem;
            flex-grow: 1;
        }
        .tabs {
            display: flex;
            gap: 1rem;
            margin-bottom: 2rem;
            border-bottom: 1px solid var(--border-color);
            padding-bottom: 0.5rem;
        }
        .tab-btn {
            background: none;
            border: none;
            color: #64748b;
            font-size: 1rem;
            font-weight: 600;
            padding: 0.5rem 1rem;
            cursor: pointer;
            transition: all 0.3s ease;
            position: relative;
        }
        .tab-btn.active {
            color: var(--text-color);
        }
        .tab-btn.active::after {
            content: '';
            position: absolute;
            bottom: -0.6rem;
            left: 0;
            right: 0;
            height: 3px;
            background: var(--primary-color);
            border-radius: 3px;
        }
        .panel {
            display: none;
        }
        .panel.active {
            display: block;
            animation: fadeIn 0.4s ease;
        }
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .grid {
            display: grid;
            grid-template-columns: 1fr;
            gap: 2rem;
        }
        @media(min-width: 768px) {
            .grid {
                grid-template-columns: 2fr 1fr;
            }
        }
        .card {
            background: var(--card-color);
            border: 1px solid var(--border-color);
            border-radius: 16px;
            padding: 2rem;
            backdrop-filter: blur(12px);
            box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);
        }
        h2 {
            font-size: 1.5rem;
            font-weight: 800;
            margin-bottom: 1.5rem;
            letter-spacing: -0.5px;
        }
        .form-group {
            margin-bottom: 1.2rem;
        }
        label {
            display: block;
            font-size: 0.85rem;
            font-weight: 600;
            margin-bottom: 0.5rem;
            color: #94a3b8;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        input, select {
            width: 100%;
            padding: 0.8rem 1rem;
            background: rgba(15, 23, 42, 0.6);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            color: white;
            font-family: inherit;
            font-size: 0.95rem;
            outline: none;
            transition: all 0.3s ease;
        }
        input:focus, select:focus {
            border-color: var(--primary-color);
            box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
        }
        button.btn {
            width: 100%;
            padding: 0.8rem 1.5rem;
            background: linear-gradient(135deg, var(--primary-color) 0%, #1d4ed8 100%);
            border: none;
            border-radius: 8px;
            color: white;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.3s ease;
            box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
        }
        button.btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 20px rgba(59, 130, 246, 0.4);
        }
        .api-key-box {
            background: rgba(16, 185, 129, 0.1);
            border: 1px dashed var(--accent-color);
            padding: 1rem;
            border-radius: 8px;
            font-family: monospace;
            font-size: 1.1rem;
            color: var(--accent-color);
            margin: 1.5rem 0;
            word-break: break-all;
            text-align: center;
        }
        .banner {
            padding: 1rem;
            border-radius: 8px;
            margin-bottom: 1.5rem;
            font-size: 0.9rem;
            font-weight: 500;
            display: none;
        }
        .banner.error {
            background: rgba(239, 68, 68, 0.15);
            border: 1px solid rgba(239, 68, 68, 0.3);
            color: #f87171;
            display: block;
        }
        .banner.success {
            background: rgba(16, 185, 129, 0.15);
            border: 1px solid rgba(16, 185, 129, 0.3);
            color: #34d399;
            display: block;
        }
        .spec-item {
            border-bottom: 1px solid var(--border-color);
            padding: 1rem 0;
        }
        .spec-item:last-child {
            border-bottom: none;
        }
        .spec-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 0.5rem;
        }
        .badge {
            font-size: 0.75rem;
            font-weight: 700;
            padding: 0.2rem 0.5rem;
            border-radius: 4px;
            text-transform: uppercase;
        }
        .badge.get { background: rgba(59, 130, 246, 0.15); color: #60a5fa; }
        .badge.post { background: rgba(16, 185, 129, 0.15); color: #34d399; }
        .badge.delete { background: rgba(239, 68, 68, 0.15); color: #f87171; }
        .tier-badge {
            background: var(--primary-color);
            color: white;
            padding: 0.2rem 0.6rem;
            border-radius: 20px;
            font-size: 0.8rem;
            font-weight: 600;
            text-transform: uppercase;
        }
    </style>
</head>
<body>
    <header>
        <div class="logo">GoCEG Developer Console</div>
        <div class="status-indicator">Gateway Status: <span style="color: var(--accent-color); font-weight: bold;">ONLINE</span></div>
    </header>

    <div class="container">
        <div class="tabs">
            <button class="tab-btn active" onclick="switchTab('dashboard')">Management Dashboard</button>
            <button class="tab-btn" onclick="switchTab('catalog')">API Catalog Docs</button>
        </div>

        <!-- DASHBOARD TAB -->
        <div id="dashboard" class="panel active">
            <div class="grid">
                <!-- Registration & Key Operations -->
                <div class="card">
                    <h2>Developer Control Center</h2>
                    <div id="notif-bar" class="banner"></div>

                    <!-- Generate form -->
                    <div id="register-section">
                        <h3>1. Register Developer Email</h3>
                        <p style="color: #94a3b8; font-size: 0.9rem; margin: 0.5rem 0 1.5rem 0;">Get onboarded into our subscription platform to obtain API access tokens.</p>
                        <div class="form-group">
                            <label>Developer Email</label>
                            <input type="email" id="reg-email" placeholder="dev@company.com">
                        </div>
                        <div class="form-group">
                            <label>Subscription Tier</label>
                            <select id="reg-tier">
                                <option value="free">Free (60 req/min, 10,000 req/mo)</option>
                                <option value="pro">Pro (1,000 req/min, 1,000,000 req/mo)</option>
                                <option value="enterprise">Enterprise (10,000 req/min, Unlimited)</option>
                            </select>
                        </div>
                        <button class="btn" onclick="registerDeveloper()">Register Profile</button>
                    </div>

                    <div id="key-section" style="margin-top: 2rem; border-top: 1px solid var(--border-color); padding-top: 2rem;">
                        <h3>2. Generate API Keys</h3>
                        <div class="form-group" style="margin-top: 1rem;">
                            <label>Registered Developer Email</label>
                            <input type="email" id="key-email" placeholder="dev@company.com">
                        </div>
                        <button class="btn" style="background: linear-gradient(135deg, var(--accent-color) 0%, #047857 100%);" onclick="generateKey()">Generate X-API-Key</button>
                        
                        <div id="secret-key-display" style="display: none;">
                            <p style="font-size: 0.9rem; color: var(--accent-color); font-weight: bold; margin-top: 1rem;">Copy your API Key immediately. It will not be shown again:</p>
                            <div class="api-key-box" id="api-key-val">bk_xxxxx</div>
                        </div>
                    </div>
                </div>

                <!-- API Quota & Usage Monitor -->
                <div class="card">
                    <h2>Usage & Analytics</h2>
                    <div class="form-group">
                        <label>Track usage for Email</label>
                        <input type="email" id="usage-email" placeholder="dev@company.com">
                    </div>
                    <button class="btn" style="padding: 0.5rem 1rem; font-size: 0.85rem; margin-bottom: 1.5rem;" onclick="checkUsage()">Fetch usage metrics</button>

                    <div id="usage-display" style="display: none;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem;">
                            <span>Subscription Tier:</span>
                            <span class="tier-badge" id="usage-tier">free</span>
                        </div>
                        <div style="font-size: 1.8rem; font-weight: 800; margin: 1rem 0;">
                            <span id="usage-hits">0</span>
                            <span style="font-size: 0.9rem; color: #94a3b8; font-weight: 400;"> hits / limit</span>
                        </div>
                        <div style="height: 10px; background: rgba(255,255,255,0.08); border-radius: 5px; overflow: hidden; margin-bottom: 1.5rem;">
                            <div id="usage-progress" style="height: 100%; width: 0%; background: var(--primary-color); transition: width 0.5s ease;"></div>
                        </div>
                        <p style="font-size: 0.85rem; color: #94a3b8;">* Counters reflect real-time live usage synced from Redis memory cache.</p>
                    </div>
                </div>
            </div>
        </div>

        <!-- API CATALOG TAB -->
        <div id="catalog" class="panel">
            <div class="card">
                <h2>API Gateways Specifications</h2>
                <p style="color: #94a3b8; font-size: 0.95rem; margin-bottom: 2rem;">Integrate your backend using standard OIDC or external authorization mechanisms.</p>
                
                <div class="spec-item">
                    <div class="spec-header">
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span class="badge get">GET</span>
                            <strong style="font-size: 1.1rem;">/api/auth/profile</strong>
                        </div>
                        <span style="color: #94a3b8; font-size: 0.85rem;">Identity Service</span>
                    </div>
                    <p style="color: #94a3b8; font-size: 0.9rem;">Returns credentials metadata. Injected downstream with X-Consumer headers.</p>
                </div>

                <div class="spec-item">
                    <div class="spec-header">
                        <div style="display: flex; align-items: center; gap: 0.5rem;">
                            <span class="badge post">POST</span>
                            <strong style="font-size: 1.1rem;">/api/payment/orders</strong>
                        </div>
                        <span style="color: #94a3b8; font-size: 0.85rem;">Payment Gateway</span>
                    </div>
                    <p style="color: #94a3b8; font-size: 0.9rem;">Creates digital transaction orders. Validates against dynamic subscription billing limits.</p>
                </div>
            </div>
        </div>
    </div>

    <script>
        function switchTab(tabId) {
            document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            
            document.getElementById(tabId).classList.add('active');
            event.target.classList.add('active');
        }

        async function registerDeveloper() {
            const email = document.getElementById('reg-email').value.trim();
            const tier = document.getElementById('reg-tier').value;
            const notif = document.getElementById('notif-bar');

            if (!email) {
                notif.className = 'banner error';
                notif.innerText = 'Email is required';
                return;
            }

            try {
                const res = await fetch('/portal/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, tier })
                });
                const data = await res.json();
                if (res.ok) {
                    notif.className = 'banner success';
                    notif.innerText = 'Developer registered successfully! You can now generate an API key.';
                    document.getElementById('key-email').value = email;
                    document.getElementById('usage-email').value = email;
                } else {
                    notif.className = 'banner error';
                    notif.innerText = data.error || 'Failed to register';
                }
            } catch(e) {
                notif.className = 'banner error';
                notif.innerText = 'Connection error';
            }
        }

        async function generateKey() {
            const email = document.getElementById('key-email').value.trim();
            const notif = document.getElementById('notif-bar');
            const display = document.getElementById('secret-key-display');
            const keyVal = document.getElementById('api-key-val');

            if (!email) {
                notif.className = 'banner error';
                notif.innerText = 'Email is required';
                return;
            }

            try {
                const res = await fetch('/portal/keys', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email })
                });
                const data = await res.json();
                if (res.ok) {
                    notif.className = 'banner success';
                    notif.innerText = 'API Key generated successfully!';
                    display.style.display = 'block';
                    keyVal.innerText = data.key;
                } else {
                    notif.className = 'banner error';
                    notif.innerText = data.error || 'Failed to generate key';
                }
            } catch(e) {
                notif.className = 'banner error';
                notif.innerText = 'Connection error';
            }
        }

        async function checkUsage() {
            const email = document.getElementById('usage-email').value.trim();
            const display = document.getElementById('usage-display');
            const hitsLabel = document.getElementById('usage-hits');
            const progress = document.getElementById('usage-progress');
            const tierLabel = document.getElementById('usage-tier');

            if (!email) return;

            try {
                const res = await fetch('/portal/usage?email=' + encodeURIComponent(email));
                const data = await res.json();
                if (res.ok) {
                    display.style.display = 'block';
                    tierLabel.innerText = data.tier;
                    
                    let limit = 10000;
                    if (data.tier === 'pro') limit = 1000000;
                    if (data.tier === 'enterprise') limit = 100000000;

                    hitsLabel.innerText = data.current_month_hits.toLocaleString() + ' / ' + limit.toLocaleString();
                    
                    const pct = Math.min((data.current_month_hits / limit) * 100, 100);
                    progress.style.width = pct + '%';
                }
            } catch(e) {}
        }
    </script>
</body>
</html>`

	w.Write([]byte(uiTemplate))
}

func (gr *GatewayRouter) handleGetCircuitBreakers(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	type cbInfo struct {
		Prefix          string    `json:"prefix"`
		State           string    `json:"state"`
		FailureCount    int       `json:"failure_count"`
		SuccessCount    int       `json:"success_count"`
		LastStateChange time.Time `json:"last_state_change"`
	}

	gr.mu.RLock()
	defer gr.mu.RUnlock()

	var data []cbInfo
	for prefix, cb := range gr.circuitBreakers {
		cb.mu.RLock()
		data = append(data, cbInfo{
			Prefix:          prefix,
			State:           string(cb.state),
			FailureCount:    cb.failureCount,
			SuccessCount:    cb.successCount,
			LastStateChange: cb.lastStateChange,
		})
		cb.mu.RUnlock()
	}

	if data == nil {
		data = []cbInfo{}
	}

	json.NewEncoder(w).Encode(data)
}

func (gr *GatewayRouter) handleGetFirewall(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.Redis == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Redis not initialized"}`))
		return
	}

	ips, err := db.Redis.SMembers(r.Context(), "blocklist:ips").Result()
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	if ips == nil {
		ips = []string{}
	}

	json.NewEncoder(w).Encode(ips)
}

func (gr *GatewayRouter) handlePostFirewall(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.Redis == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Redis not initialized"}`))
		return
	}

	var payload struct {
		IP string `json:"ip"`
	}

	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Invalid request payload"}`))
		return
	}

	payload.IP = strings.TrimSpace(payload.IP)
	if payload.IP == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "IP address cannot be empty"}`))
		return
	}

	ctx := r.Context()

	// Add to blocklist
	err1 := db.Redis.Set(ctx, "blocklist:ip:"+payload.IP, "blocked", 0).Err()
	err2 := db.Redis.SAdd(ctx, "blocklist:ips", payload.IP).Err()

	if err1 != nil || err2 != nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Failed to block IP in Redis"}`))
		return
	}

	gr.log.Info("IP %s manually blocked by Admin", payload.IP)
	w.WriteHeader(http.StatusCreated)
	w.Write([]byte(`{"success": true, "message": "IP address successfully blocked"}`))
}

func (gr *GatewayRouter) handleDeleteFirewall(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.Redis == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Redis not initialized"}`))
		return
	}

	ip := r.URL.Query().Get("ip")
	ip = strings.TrimSpace(ip)
	if ip == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "IP parameter is required"}`))
		return
	}

	ctx := r.Context()

	// Remove from blocklist
	err1 := db.Redis.Del(ctx, "blocklist:ip:"+ip).Err()
	err2 := db.Redis.SRem(ctx, "blocklist:ips", ip).Err()

	if err1 != nil || err2 != nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Failed to unblock IP in Redis"}`))
		return
	}

	gr.log.Info("IP %s manually unblocked by Admin", ip)
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"success": true, "message": "IP address successfully unblocked"}`))
}

func (gr *GatewayRouter) LoadRoutes() {
	gr.mu.Lock()
	defer gr.mu.Unlock()

	if db.DB == nil {
		gr.log.Warn("Database not initialized, loading default hardcoded routes")
		gr.routes = []RouteConfig{
			{Prefix: "/api/auth", Target: "http://localhost:8600", ServiceName: "identity-provider", CanaryWeight: 0},
			{Prefix: "/api/payment", Target: "http://localhost:8083", ServiceName: "payment-gateway", CanaryWeight: 0},
			{Prefix: "/api/storage", Target: "http://localhost:8082", ServiceName: "storage-gateway", CanaryWeight: 0},
			{Prefix: "/api/whatsapp", Target: "http://localhost:8610", ServiceName: "go-whatsapp", CanaryWeight: 0},
		}
	} else {
		var dbRoutes []models.GatewayRoute
		if err := db.DB.Find(&dbRoutes).Error; err != nil {
			gr.log.Error("Failed to fetch gateway routes from DB: %v", err)
		} else {
			var newRoutes []RouteConfig
			for _, r := range dbRoutes {
				newRoutes = append(newRoutes, RouteConfig{
					Prefix:       r.Prefix,
					Target:       r.Target,
					ServiceName:  r.ServiceName,
					CanaryTarget: r.CanaryTarget,
					CanaryWeight: r.CanaryWeight,
				})
			}
			gr.routes = newRoutes
		}
	}

	// Dynamic update of circuit breakers (without clearing existing ones' states)
	for _, route := range gr.routes {
		if _, exists := gr.circuitBreakers[route.Prefix]; !exists {
			gr.circuitBreakers[route.Prefix] = &CircuitBreaker{
				state:           StateClosed,
				lastStateChange: time.Now(),
			}
		}
	}
}

func (gr *GatewayRouter) handleGetRoutes(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	var dbRoutes []models.GatewayRoute
	if err := db.DB.Order("prefix ASC").Find(&dbRoutes).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	json.NewEncoder(w).Encode(dbRoutes)
}

func (gr *GatewayRouter) handlePostRoute(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	var payload models.GatewayRoute
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Invalid request payload"}`))
		return
	}

	payload.Prefix = strings.TrimSpace(payload.Prefix)
	payload.Target = strings.TrimSpace(payload.Target)

	if payload.Prefix == "" || payload.Target == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Prefix and Target cannot be empty"}`))
		return
	}

	var existing models.GatewayRoute
	err := db.DB.Where("prefix = ?", payload.Prefix).First(&existing).Error
	if err == nil {
		// Update existing
		existing.Target = payload.Target
		existing.ServiceName = payload.ServiceName
		existing.CanaryTarget = payload.CanaryTarget
		existing.CanaryWeight = payload.CanaryWeight
		if errSave := db.DB.Save(&existing).Error; errSave != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": errSave.Error()})
			return
		}
	} else {
		// Create new
		if errCreate := db.DB.Create(&payload).Error; errCreate != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": errCreate.Error()})
			return
		}
	}

	// Reload routes
	gr.LoadRoutes()

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"success": true, "message": "Gateway route saved and applied"}`))
}

func (gr *GatewayRouter) handleDeleteRoute(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	prefix := r.URL.Query().Get("prefix")
	prefix = strings.TrimSpace(prefix)
	if prefix == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Prefix parameter is required"}`))
		return
	}

	if err := db.DB.Where("prefix = ?", prefix).Delete(&models.GatewayRoute{}).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	// Reload routes
	gr.LoadRoutes()

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"success": true, "message": "Gateway route deleted and applied"}`))
}

func (gr *GatewayRouter) handleGetConsumers(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	var consumers []models.Consumer
	if err := db.DB.Preload("APIKeys").Order("created_at DESC").Find(&consumers).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	if consumers == nil {
		consumers = []models.Consumer{}
	}

	json.NewEncoder(w).Encode(consumers)
}

func (gr *GatewayRouter) handlePostConsumer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	var body struct {
		Email string `json:"email"`
		Tier  string `json:"tier"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Email == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Invalid request body"}`))
		return
	}

	body.Tier = strings.ToLower(strings.TrimSpace(body.Tier))
	if body.Tier == "" {
		body.Tier = "free"
	}

	if body.Tier != "free" && body.Tier != "pro" && body.Tier != "enterprise" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Invalid subscription tier. Must be free, pro, or enterprise"}`))
		return
	}

	var consumer models.Consumer
	err := db.DB.Where("email = ?", body.Email).First(&consumer).Error
	if err == nil {
		// Update existing tier
		consumer.Tier = body.Tier
		db.DB.Save(&consumer)

		// Re-sync all of their active keys to Redis with the new tier
		var keys []models.APIKey
		db.DB.Where("consumer_id = ? AND is_active = ?", consumer.ID, true).Find(&keys)
		for _, k := range keys {
			db.SyncAPIKeyToRedis(k.Key, consumer.ID, consumer.Tier, k.Scopes, true)
		}
	} else {
		// Create new
		consumer = models.Consumer{
			Email: body.Email,
			Tier:  body.Tier,
		}
		if errCreate := db.DB.Create(&consumer).Error; errCreate != nil {
			w.WriteHeader(http.StatusInternalServerError)
			json.NewEncoder(w).Encode(map[string]string{"error": errCreate.Error()})
			return
		}
	}

	json.NewEncoder(w).Encode(consumer)
}

func (gr *GatewayRouter) handleDeleteConsumer(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	id := r.URL.Query().Get("id")
	if id == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "id parameter is required"}`))
		return
	}

	// Find active keys to revoke from Redis first
	var keys []models.APIKey
	db.DB.Where("consumer_id = ?", id).Find(&keys)
	for _, k := range keys {
		db.SyncAPIKeyToRedis(k.Key, id, "", "", false)
	}

	// Delete keys and consumer
	db.DB.Where("consumer_id = ?", id).Delete(&models.APIKey{})
	if err := db.DB.Delete(&models.Consumer{}, "id = ?", id).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	w.Write([]byte(`{"success": true, "message": "Consumer and keys successfully deleted"}`))
}

func (gr *GatewayRouter) handlePostAPIKey(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	var body struct {
		ConsumerID string `json:"consumer_id"`
		Scopes     string `json:"scopes"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.ConsumerID == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "Invalid request body"}`))
		return
	}

	var consumer models.Consumer
	if err := db.DB.First(&consumer, "id = ?", body.ConsumerID).Error; err != nil {
		w.WriteHeader(http.StatusNotFound)
		w.Write([]byte(`{"error": "Consumer not found"}`))
		return
	}

	if body.Scopes == "" {
		body.Scopes = "*"
	}

	// Generate secure random key prefix
	newKey := fmt.Sprintf("bk_%s_%s", consumer.Tier, uuid.New().String())
	apiKey := models.APIKey{
		Key:        newKey,
		ConsumerID: consumer.ID,
		IsActive:   true,
		Scopes:     body.Scopes,
	}

	if err := db.DB.Create(&apiKey).Error; err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
		return
	}

	// Sync to Redis
	db.SyncAPIKeyToRedis(newKey, consumer.ID, consumer.Tier, apiKey.Scopes, true)

	json.NewEncoder(w).Encode(apiKey)
}

func (gr *GatewayRouter) handleDeleteAPIKey(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.DB == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Database not initialized"}`))
		return
	}

	key := r.URL.Query().Get("key")
	if key == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "key parameter is required"}`))
		return
	}

	var apiKey models.APIKey
	if err := db.DB.First(&apiKey, "key = ?", key).Error; err != nil {
		w.WriteHeader(http.StatusNotFound)
		w.Write([]byte(`{"error": "API Key not found"}`))
		return
	}

	// Revoke from Redis
	db.SyncAPIKeyToRedis(key, apiKey.ConsumerID, "", "", false)

	// Delete from DB
	db.DB.Delete(&apiKey)

	w.Write([]byte(`{"success": true, "message": "API Key successfully revoked"}`))
}

func (gr *GatewayRouter) handleGetConsumerUsage(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if db.Redis == nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Redis not initialized"}`))
		return
	}

	id := r.URL.Query().Get("id")
	if id == "" {
		w.WriteHeader(http.StatusBadRequest)
		w.Write([]byte(`{"error": "id parameter is required"}`))
		return
	}

	monthYear := time.Now().Format("01_2006")
	quotaKey := fmt.Sprintf("quota:%s:%s", id, monthYear)

	var currentVal int64 = 0
	valStr, err := db.Redis.Get(r.Context(), quotaKey).Result()
	if err == nil && valStr != "" {
		fmt.Sscanf(valStr, "%d", &currentVal)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"consumer_id":        id,
		"month_year":         monthYear,
		"current_month_hits": currentVal,
	})
}

func (gr *GatewayRouter) handleGetTransactions(w http.ResponseWriter, r *http.Request) {
	resp, err := http.Get("http://localhost:8083/api/payment/transactions")
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Payment service offline"}`))
		return
	}
	defer resp.Body.Close()

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(resp.StatusCode)
	io.Copy(w, resp.Body)
}

func (gr *GatewayRouter) handleGetStorageObjects(w http.ResponseWriter, r *http.Request) {
	client := &http.Client{Timeout: 10 * time.Second}
	req, err := http.NewRequest(r.Method, "http://localhost:8082/api/storage/objects", r.Body)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "failed to build request"}`))
		return
	}
	for k, vv := range r.Header {
		for _, v := range vv {
			req.Header.Add(k, v)
		}
	}
	resp, err := client.Do(req)
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		w.Write([]byte(`{"error": "Storage service offline"}`))
		return
	}
	defer resp.Body.Close()

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(resp.StatusCode)
	io.Copy(w, resp.Body)
}
