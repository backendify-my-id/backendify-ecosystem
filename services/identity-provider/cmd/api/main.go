package main

import (
	"log"
	"os"
	"strings"
	"time"

	"backendify-ecosystem/services/identity-provider/internal/auth"
	"backendify-ecosystem/services/identity-provider/internal/auth/delivery"
	"backendify-ecosystem/services/identity-provider/internal/auth/repository"
	"backendify-ecosystem/services/identity-provider/internal/auth/service"
	"backendify-ecosystem/services/identity-provider/internal/config"
	"backendify-ecosystem/services/identity-provider/internal/middleware"

	"github.com/gofiber/contrib/v3/websocket"
	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/gofiber/fiber/v3/middleware/limiter"
	"github.com/gofiber/fiber/v3/middleware/logger"
	"github.com/joho/godotenv"
)


func main() {
	// Load env
	if err := godotenv.Load(); err != nil {
		log.Println("Warning: No .env file found")
	}

	// Connect Database and Redis
	config.ConnectDatabase()
	config.ConnectRedis()

	// Initialize Clean Architecture layers
	repo := repository.NewPostgresRepository(config.DB)
	svc := service.NewAuthService(repo, config.RedisClient)
	handler := delivery.NewHttpHandler(svc)

	// Create Fiber App
	app := fiber.New(fiber.Config{
		AppName:      os.Getenv("APP_NAME"),
		ServerHeader: "Fiber",
	})

	// Global Middlewares
	app.Use(logger.New())

	corsOrigin := os.Getenv("CORS_ORIGIN")
	if corsOrigin != "" {
		origins := strings.Split(corsOrigin, ",")
		for i := range origins {
			origins[i] = strings.TrimSpace(origins[i])
		}
		app.Use(cors.New(cors.Config{
			AllowOrigins:     origins,
			AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Idempotency-Key"},
			AllowMethods:     []string{"GET", "POST", "HEAD", "PUT", "DELETE", "PATCH", "OPTIONS"},
			AllowCredentials: true,
		}))
	} else {
		app.Use(cors.New(cors.Config{
			AllowCredentials: true,
		}))
	}

	// Limiters
	apiLimiter := limiter.New(limiter.Config{
		Max:        60,
		Expiration: 1 * time.Minute,
		KeyGenerator: func(c fiber.Ctx) string {
			return c.IP()
		},
		LimitReached: func(c fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"success": false,
				"message": "Too many requests from this IP. Please try again in a minute.",
			})
		},
	})

	loginLimiter := limiter.New(limiter.Config{
		Max:        20,
		Expiration: 1 * time.Minute,
		KeyGenerator: func(c fiber.Ctx) string {
			return c.IP()
		},
		LimitReached: func(c fiber.Ctx) error {
			return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{
				"success": false,
				"message": "Too many login attempts. Please try again in a minute.",
			})
		},
	})

	// --- Routes Setup ---

	// WebSocket real-time telemetry
	app.Get("/ws", func(c fiber.Ctx) error {
		if websocket.IsWebSocketUpgrade(c) {
			return c.Next()
		}
		return fiber.ErrUpgradeRequired
	}, websocket.New(delivery.HandleWebSocket))

	// General API Group
	api := app.Group("/api")
	api.Get("/oidc/client/:client_id", handler.GetClientPublicInfo)
	api.Post("/register", apiLimiter, handler.Register)
	api.Post("/verify-email", apiLimiter, handler.VerifyEmail)
	api.Post("/resend-otp", apiLimiter, handler.ResendOTP)
	api.Post("/forgot-password", apiLimiter, handler.ForgotPassword)
	api.Post("/reset-password", apiLimiter, handler.ResetPassword)
	api.Post("/login", loginLimiter, handler.Login)
	api.Post("/login/mfa", loginLimiter, handler.VerifyMfaLogin)
	api.Post("/refresh", apiLimiter, handler.Refresh)
	api.Post("/logout", handler.Logout)

	// OIDC & OAuth2
	app.Get("/oauth/authorize", handler.Authorize)
	app.Post("/oauth/token", handler.Token)
	app.Get("/oauth/client-info", handler.GetClientInfo)
	app.Get("/.well-known/openid-configuration", handler.OpenIDConfiguration)

	// Protected Group
	protected := app.Group("/")
	protected.Use(middleware.AuthMiddleware)
	
	protected.Get("/api/userinfo", handler.UserInfo)
	protected.Post("/api/oidc/consent", handler.SubmitConsent)
	protected.Get("/api/profile", handler.GetProfile)
	protected.Put("/api/profile", handler.UpdateProfile)
	protected.Get("/api/mfa/setup", handler.SetupMfa)
	protected.Post("/api/mfa/enable", handler.EnableMfa)
	protected.Post("/api/mfa/disable", handler.DisableMfa)

	// Session management
	protected.Get("/api/profile/sessions", handler.GetSessions)
	protected.Delete("/api/profile/sessions/:id", handler.RevokeSession)
	protected.Delete("/api/profile/sessions", handler.RevokeAllOtherSessions)

	// High-security changes
	protected.Post("/api/profile/email-change/step1-initiate", handler.InitiateEmailChangeStep1)
	protected.Post("/api/profile/email-change/step1-verify", handler.VerifyEmailChangeStep1)
	protected.Post("/api/profile/email-change/step2-check", handler.CheckNewEmailStep2)
	protected.Post("/api/profile/email-change/step3-confirm", handler.ConfirmEmailChangeStep3)

	protected.Post("/api/profile/change-password/step1-verify", handler.ChangePasswordStep1)
	protected.Post("/api/profile/change-password/step2-mfa", handler.ChangePasswordStep2Mfa)
	protected.Post("/api/profile/change-password/step3-update", handler.ChangePasswordStep3Update)

	// Notifications
	protected.Get("/api/notifications", handler.GetNotifications)
	protected.Post("/api/notifications", handler.CreateNotification)
	protected.Put("/api/notifications/read", handler.MarkAllNotificationsRead)

	// Admin Governance Group
	admin := app.Group("/api/admin")
	admin.Use(middleware.AuthMiddleware)

	admin.Get("/clients", middleware.RequireRole("admin", "developer"), handler.GetClients)
	admin.Post("/clients", middleware.RequireRole("admin", "developer"), handler.CreateClient)
	admin.Put("/clients/:id", middleware.RequireRole("admin", "developer"), handler.UpdateClient)
	admin.Delete("/clients/:id", middleware.RequireRole("admin", "developer"), handler.DeleteClient)
	admin.Post("/clients/:id/regenerate-secret", middleware.RequireRole("admin", "developer"), handler.RegenerateClientSecret)

	admin.Get("/users", middleware.RequireRole("admin", "idp_support"), handler.GetUsers)
	admin.Put("/users/:id/role", middleware.RequireRole("admin"), handler.UpdateUserRole)
	admin.Put("/users/:id/status", middleware.RequireRole("admin", "idp_support"), handler.UpdateUserStatus)
	admin.Put("/users/:id/unlock", middleware.RequireRole("admin", "idp_support"), handler.UnlockUser)
	admin.Delete("/users/:id", middleware.RequireRole("admin"), handler.DeleteUser)
	admin.Get("/audit-logs", middleware.RequireRole("admin"), handler.GetAuditLogs)

	// Start Background Garbage Collector for Refresh Tokens
	go func() {
		ticker := time.NewTicker(12 * time.Hour)
		defer ticker.Stop()
		for range ticker.C {
			log.Println("[GC] Running database session cleanup...")
			result := config.DB.Where("revoked = ? OR expires_at < NOW()", true).Delete(&auth.RefreshToken{})
			if result.Error != nil {
				log.Printf("[GC Error] Failed to purge expired sessions: %v", result.Error)
			} else {
				log.Printf("[GC] Successfully purged %d obsolete sessions from database.", result.RowsAffected)
			}
		}
	}()

	// Start Server
	port := os.Getenv("APP_PORT")
	if port == "" {
		port = "8000"
	}

	log.Printf("Starting server on port %s", port)
	if err := app.Listen(":" + port); err != nil {
		log.Fatalf("Error starting server: %v", err)
	}
}
