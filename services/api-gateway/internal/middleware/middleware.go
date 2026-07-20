package middleware

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"os"
	"strings"
	"time"

	"backendify-ecosystem/services/api-gateway/internal/db"
	"backendify-ecosystem/services/api-gateway/internal/models"
	"backendify-ecosystem/services/shared/logger"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

// Injected headers
const (
	HeaderTraceID      = "X-Trace-ID"
	HeaderConsumerID   = "X-Consumer-ID"
	HeaderConsumerTier = "X-Consumer-Tier"
	HeaderConsumerRole = "X-Consumer-Role"
	HeaderAPIKey       = "X-API-Key"
)

// Custom Response Writer to capture status code for logging
type responseWriter struct {
	http.ResponseWriter
	statusCode int
}

func (rw *responseWriter) WriteHeader(code int) {
	rw.statusCode = code
	rw.ResponseWriter.WriteHeader(code)
}

func (rw *responseWriter) Write(b []byte) (int, error) {
	if rw.statusCode == 0 {
		rw.statusCode = http.StatusOK
	}
	return rw.ResponseWriter.Write(b)
}

// LoggingAndTraceIDMiddleware injects dynamic Trace IDs and logs requests
func LoggingAndTraceIDMiddleware(log *logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Generate or extract trace ID
		traceID := r.Header.Get(HeaderTraceID)
		if traceID == "" {
			traceID = uuid.New().String()
		}
		r.Header.Set(HeaderTraceID, traceID)
		w.Header().Set(HeaderTraceID, traceID)

		// Bypass responseWriter wrapping for WebSockets to preserve http.Hijacker interface
		if strings.ToLower(r.Header.Get("Upgrade")) == "websocket" {
			log.Info("[%s] WS Upgrade request passed directly: %s", traceID, r.URL.Path)
			next.ServeHTTP(w, r)
			return
		}

		rw := &responseWriter{ResponseWriter: w, statusCode: 0}
		start := time.Now()

		next.ServeHTTP(rw, r)

		duration := time.Since(start)
		log.Info("[%s] %s %s | Status: %d | Dur: %v | IP: %s",
			traceID, r.Method, r.URL.Path, rw.statusCode, duration, getClientIP(r))

		if db.Redis != nil {
			logLine := fmt.Sprintf("[%s] %s %s | Status: %d | Dur: %v | IP: %s",
				traceID, r.Method, r.URL.Path, rw.statusCode, duration, getClientIP(r))
			db.Redis.Publish(r.Context(), "gateway:logs", logLine)
		}
	})
}

// SecurityGuardMiddleware enforces payload limit and blocks bad IPs
func SecurityGuardMiddleware(log *logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := getClientIP(r)

		// 1. IP Blocklist check
		if db.Redis != nil {
			isBlocked, err := db.Redis.Exists(r.Context(), "blocklist:ip:"+ip).Result()
			if err == nil && isBlocked > 0 {
				log.Warn("Blocked request from blacklisted IP: %s", ip)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusForbidden)
				w.Write([]byte(`{"error": "Access denied from this IP"}`))
				return
			}
		}

		// 2. Payload size limiter (Max 5MB for non-multipart requests)
		if !strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/") {
			r.Body = http.MaxBytesReader(w, r.Body, 5*1024*1024) // 5MB limit
		}

		next.ServeHTTP(w, r)
	})
}

// AuthMiddleware handles JWT verification (internal) & API Key verification (external)
func AuthMiddleware(log *logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader := r.Header.Get("Authorization")
		apiKeyHeader := r.Header.Get(HeaderAPIKey)

		var consumerID, consumerTier, consumerRole string

		// 1. Check for Internal JWT
		tokenStr := ""
		if authHeader != "" && strings.HasPrefix(authHeader, "Bearer ") {
			tokenStr = strings.TrimPrefix(authHeader, "Bearer ")
		} else if cookie, errCookie := r.Cookie("token"); errCookie == nil && cookie.Value != "" {
			tokenStr = cookie.Value
		} else if qToken := r.URL.Query().Get("token"); qToken != "" {
			tokenStr = qToken
		}

		if tokenStr != "" {
			secret := os.Getenv("APP_SECRET")
			if secret == "" {
				secret = "super-secret-key-backendify"
			}

			token, err := jwt.Parse(tokenStr, func(token *jwt.Token) (interface{}, error) {
				return []byte(secret), nil
			})

			if err == nil && token.Valid {
				if claims, ok := token.Claims.(jwt.MapClaims); ok {
					consumerID, _ = claims["sub"].(string)
					consumerTier = "internal"
					
					// Parse roles from token
					if roles, ok := claims["roles"].([]interface{}); ok {
						var rolesList []string
						for _, r := range roles {
							if rStr, ok := r.(string); ok {
								rolesList = append(rolesList, rStr)
							}
						}
						consumerRole = strings.Join(rolesList, ",")
					} else {
						consumerRole = "user"
					}
				}
			}
		}

		// 2. If no valid JWT, check External API Key
		var scopes string
		var consumerEmail string
		if consumerID == "" && apiKeyHeader != "" {
			ctx := r.Context()
			cachedVal, err := db.Redis.Get(ctx, "api_key:"+apiKeyHeader).Result()
			if err == nil && cachedVal != "" {
				parts := strings.Split(cachedVal, ",")
				if len(parts) >= 2 {
					consumerID = parts[0]
					consumerTier = parts[1]
					consumerRole = "external"
					if len(parts) >= 3 {
						scopes = parts[2]
					} else {
						scopes = "*"
					}
					var consumerRecord models.Consumer
					if errDb := db.DB.First(&consumerRecord, "id = ?", consumerID).Error; errDb == nil {
						consumerEmail = consumerRecord.Email
					}
				}
			} else {
				// Fallback to PostgreSQL
				var apiKeyRecord models.APIKey
				if err := db.DB.First(&apiKeyRecord, "key = ? AND is_active = ?", apiKeyHeader, true).Error; err == nil {
					var consumerRecord models.Consumer
					if err := db.DB.First(&consumerRecord, "id = ?", apiKeyRecord.ConsumerID).Error; err == nil {
						consumerID = consumerRecord.ID
						consumerTier = consumerRecord.Tier
						consumerRole = "external"
						scopes = apiKeyRecord.Scopes
						consumerEmail = consumerRecord.Email

						// Cache key in Redis
						db.SyncAPIKeyToRedis(apiKeyRecord.Key, consumerRecord.ID, consumerRecord.Tier, apiKeyRecord.Scopes, true)
					}
				}
			}
		}

		// 3. Fallback: Public Guest Traffic
		if consumerID == "" {
			consumerID = getClientIP(r)
			consumerTier = "guest"
			consumerRole = "public"
			scopes = ""
		}

		// Enforce authentication for WhatsApp & Music Gateway routes
		if strings.HasPrefix(r.URL.Path, "/api/whatsapp") || strings.HasPrefix(r.URL.Path, "/api/music") {
			if consumerRole == "public" || consumerRole == "guest" || consumerTier == "guest" {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusUnauthorized)
				w.Write([]byte(`{"error": "Unauthorized: Valid API Key or Session token required"}`))
				return
			}
		}

		// Inject consumer context headers to downstream
		r.Header.Set(HeaderConsumerID, consumerID)
		r.Header.Set(HeaderConsumerTier, consumerTier)
		r.Header.Set(HeaderConsumerRole, consumerRole)
		r.Header.Set("X-Consumer-Scopes", scopes)
		if consumerEmail != "" {
			r.Header.Set("X-Consumer-Email", consumerEmail)
		}

		next.ServeHTTP(w, r)
	})
}

// ScopeEnforcerMiddleware checks if the external client has required scope permissions
func ScopeEnforcerMiddleware(log *logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		role := r.Header.Get(HeaderConsumerRole)
		if role != "external" {
			next.ServeHTTP(w, r)
			return
		}

		scopesHeader := r.Header.Get("X-Consumer-Scopes")
		if scopesHeader == "" || scopesHeader == "*" {
			next.ServeHTTP(w, r)
			return
		}

		scopes := strings.Split(scopesHeader, ",")

		// Simple ACL scope routing checks:
		// 1. Payment write operations require 'write:payment'
		if strings.HasPrefix(r.URL.Path, "/api/payment") && (r.Method == "POST" || r.Method == "PUT" || r.Method == "DELETE") {
			hasScope := false
			for _, s := range scopes {
				if s == "write:payment" {
					hasScope = true
					break
				}
			}
			if !hasScope {
				log.Warn("Scope mismatch: External request to %s rejected. Missing write:payment", r.URL.Path)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusForbidden)
				w.Write([]byte(`{"error": "Forbidden: missing scope write:payment"}`))
				return
			}
		}

		// 2. Profile read operations require 'read:profile'
		if strings.HasPrefix(r.URL.Path, "/api/auth/profile") && r.Method == "GET" {
			hasScope := false
			for _, s := range scopes {
				if s == "read:profile" {
					hasScope = true
					break
				}
			}
			if !hasScope {
				log.Warn("Scope mismatch: External request to %s rejected. Missing read:profile", r.URL.Path)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusForbidden)
				w.Write([]byte(`{"error": "Forbidden: missing scope read:profile"}`))
				return
			}
		}

		// 3. WhatsApp operations require 'whatsapp' scope
		if strings.HasPrefix(r.URL.Path, "/api/whatsapp") {
			hasScope := false
			for _, s := range scopes {
				if s == "whatsapp" {
					hasScope = true
					break
				}
			}
			if !hasScope {
				log.Warn("Scope mismatch: External request to %s rejected. Missing whatsapp scope", r.URL.Path)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusForbidden)
				w.Write([]byte(`{"error": "Forbidden: missing scope whatsapp"}`))
				return
			}
		}

		next.ServeHTTP(w, r)
	})
}

// RateLimitMiddleware checks and enforces rate limits in Redis
func RateLimitMiddleware(log *logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if db.Redis == nil {
			next.ServeHTTP(w, r)
			return
		}

		// Bypass rate limiting for public OIDC and oauth endpoints
		if strings.HasPrefix(r.URL.Path, "/api/auth/oauth") || 
		   strings.HasPrefix(r.URL.Path, "/api/auth/.well-known") {
			next.ServeHTTP(w, r)
			return
		}

		consumerID := r.Header.Get(HeaderConsumerID)
		tier := r.Header.Get(HeaderConsumerTier)

		// Unlimited limits for internal/admin
		if tier == "internal" || strings.Contains(r.Header.Get(HeaderConsumerRole), "admin") {
			next.ServeHTTP(w, r)
			return
		}

		// Get limit based on tier
		var limit int64
		switch tier {
		case "guest":
			limit = 10 // 10 req/min for unauthenticated guest
		case "free":
			limit = 60 // 60 req/min
		case "pro":
			limit = 1000 // 1000 req/min
		case "enterprise":
			limit = 10000 // 10000 req/min
		default:
			limit = 60
		}

		ctx := r.Context()
		minuteKey := time.Now().Unix() / 60
		redisKey := fmt.Sprintf("rate_limit:%s:%d", consumerID, minuteKey)

		// Atomic increment in Redis
		pipe := db.Redis.Pipeline()
		incr := pipe.Incr(ctx, redisKey)
		pipe.Expire(ctx, redisKey, 60*time.Second)
		_, err := pipe.Exec(ctx)

		if err != nil {
			log.Error("Rate limiting pipeline execution failed: %v", err)
			next.ServeHTTP(w, r)
			return
		}

		count := incr.Val()
		if count > limit {
			log.Warn("Rate limit exceeded for Consumer ID %s (%s). Limit: %d. Hits: %d", consumerID, tier, limit, count)
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusTooManyRequests)
			w.Write([]byte(`{"error": "Too many requests. Rate limit exceeded."}`))
			return
		}

		next.ServeHTTP(w, r)
	})
}

// QuotaMiddleware checks subscription quota usage and counts successful hits
type quotaResponseWriter struct {
	http.ResponseWriter
	consumerID string
	monthYear  string
	committed  bool
}

func (q *quotaResponseWriter) WriteHeader(code int) {
	if !q.committed {
		q.committed = true
		if code >= 200 && code < 300 {
			if db.Redis != nil {
				ctx := context.Background()
				quotaKey := fmt.Sprintf("quota:%s:%s", q.consumerID, q.monthYear)
				db.Redis.Incr(ctx, quotaKey)
			}
		}
	}
	q.ResponseWriter.WriteHeader(code)
}

func (q *quotaResponseWriter) Write(b []byte) (int, error) {
	if !q.committed {
		q.committed = true
		if db.Redis != nil {
			ctx := context.Background()
			quotaKey := fmt.Sprintf("quota:%s:%s", q.consumerID, q.monthYear)
			db.Redis.Incr(ctx, quotaKey)
		}
	}
	return q.ResponseWriter.Write(b)
}

func QuotaMiddleware(log *logger.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Bypass responseWriter wrapping for WebSockets to preserve http.Hijacker interface
		if strings.ToLower(r.Header.Get("Upgrade")) == "websocket" {
			next.ServeHTTP(w, r)
			return
		}

		role := r.Header.Get(HeaderConsumerRole)
		tier := r.Header.Get(HeaderConsumerTier)

		// Only enforce quota for external subscribers
		if role != "external" || db.Redis == nil {
			next.ServeHTTP(w, r)
			return
		}

		consumerID := r.Header.Get(HeaderConsumerID)
		monthYear := time.Now().Format("01_2006") // format MM_YYYY
		quotaKey := fmt.Sprintf("quota:%s:%s", consumerID, monthYear)

		// Get limit based on subscription plan
		var limit int64 = 10000 // default Free
		switch tier {
		case "free":
			limit = 10000
		case "pro":
			limit = 1000000
		case "enterprise":
			limit = 100000000
		}

		ctx := r.Context()
		currentValStr, err := db.Redis.Get(ctx, quotaKey).Result()
		if err != nil && err != redis.Nil {
			log.Error("Failed to fetch quota from Redis: %v", err)
		}

		var currentVal int64 = 0
		if currentValStr != "" {
			fmt.Sscanf(currentValStr, "%d", &currentVal)
		}

		if currentVal >= limit {
			log.Warn("Quota limit breached for Consumer %s. Limit: %d. Current: %d", consumerID, limit, currentVal)
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusPaymentRequired) // 402 Payment Required
			w.Write([]byte(`{"error": "Subscription quota limit reached. Please upgrade your plan."}`))
			return
		}

		// Wrap response writer to record quota usage upon successful downstream execution
		qrw := &quotaResponseWriter{
			ResponseWriter: w,
			consumerID:     consumerID,
			monthYear:      monthYear,
			committed:      false,
		}

		next.ServeHTTP(qrw, r)
	})
}

// Helpers
func getClientIP(r *http.Request) string {
	// Check headers injected by proxies
	if ip := r.Header.Get("X-Forwarded-For"); ip != "" {
		return strings.Split(ip, ",")[0]
	}
	if ip := r.Header.Get("X-Real-IP"); ip != "" {
		return ip
	}
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	return ip
}

// CorsMiddleware handles CORS preflight requests and headers at the entry point of the gateway
func CorsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Sanitize/Strip any client-injected consumer authentication headers to prevent spoofing
		for k := range r.Header {
			if strings.HasPrefix(strings.ToLower(k), "x-consumer-") {
				r.Header.Del(k)
			}
		}

		origin := r.Header.Get("Origin")
		if origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		} else {
			w.Header().Set("Access-Control-Allow-Origin", "*")
		}
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key, X-Trace-ID")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Credentials", "true")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}
