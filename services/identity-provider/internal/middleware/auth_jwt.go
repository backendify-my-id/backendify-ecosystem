package middleware

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"time"

	"backendify-ecosystem/services/identity-provider/internal/auth"
	"backendify-ecosystem/services/identity-provider/internal/config"
	"github.com/gofiber/fiber/v3"
	"github.com/golang-jwt/jwt/v5"
)

type ResponseHelper struct {
	Success bool        `json:"success"`
	Message string      `json:"message"`
	Data    interface{} `json:"data,omitempty"`
}

func SendError(c fiber.Ctx, status int, message string) error {
	return c.Status(status).JSON(ResponseHelper{
		Success: false,
		Message: message,
	})
}

func AuthMiddleware(c fiber.Ctx) error {
	// Trust Gateway authentication for external API Key clients
	if c.Get("X-Consumer-Role") == "external" {
		consumerID := c.Get("X-Consumer-ID")
		if consumerID == "" {
			return SendError(c, fiber.StatusUnauthorized, "Missing consumer context from API Gateway")
		}

		// 1. Read consumer email injected by API Gateway
		email := c.Get("X-Consumer-Email")
		if email == "" {
			email = "developer@external.local"
		}

		// 2. Map consumer email to matching User ID in IDP database
		var userID string
		var user struct {
			ID string
		}
		if err := config.DB.Table("users").Select("id").Where("email = ?", email).First(&user).Error; err == nil {
			userID = user.ID
		} else {
			userID = consumerID // fallback
		}

		c.Locals("user_id", userID)
		c.Locals("email", email)
		c.Locals("roles", []string{"external"})
		return c.Next()
	}

	authHeader := c.Get("Authorization")
	if authHeader == "" {
		return SendError(c, fiber.StatusUnauthorized, "Missing Authorization header")
	}

	parts := strings.Split(authHeader, " ")
	if len(parts) != 2 || parts[0] != "Bearer" {
		return SendError(c, fiber.StatusUnauthorized, "Invalid Authorization header format")
	}

	tokenStr := parts[1]
	secret := os.Getenv("APP_SECRET")
	if secret == "" {
		secret = "super-secret-key-backendify"
	}

	token, err := jwt.Parse(tokenStr, func(token *jwt.Token) (interface{}, error) {
		return []byte(secret), nil
	})

	if err != nil || !token.Valid {
		return SendError(c, fiber.StatusUnauthorized, "Invalid or expired token")
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return SendError(c, fiber.StatusUnauthorized, "Invalid token claims")
	}

	jti, _ := claims["jti"].(string)
	redisCtx := context.Background()
	if jti != "" {
		isBlacklisted, errBlacklist := config.RedisClient.Exists(redisCtx, "blacklist:jwt:"+jti).Result()
		if errBlacklist == nil && isBlacklisted > 0 {
			return SendError(c, fiber.StatusUnauthorized, "Session has been revoked or logged out")
		}
	}

	sid, _ := claims["sid"].(string)
	if sid != "" {
		isRevoked, errRevoked := config.RedisClient.Exists(redisCtx, "session:revoked:"+sid).Result()
		if errRevoked == nil && isRevoked > 0 {
			return SendError(c, fiber.StatusUnauthorized, "Session has been revoked or is invalid")
		}

		var session auth.RefreshToken
		if err := config.DB.Select("revoked").Where("id = ?", sid).First(&session).Error; err != nil {
			config.RedisClient.Set(redisCtx, "session:revoked:"+sid, "1", time.Hour)
			return SendError(c, fiber.StatusUnauthorized, "Session has been revoked or is invalid")
		}
		if session.Revoked {
			config.RedisClient.Set(redisCtx, "session:revoked:"+sid, "1", time.Hour)
			return SendError(c, fiber.StatusUnauthorized, "Session has been revoked")
		}
	}

	userID, _ := claims["sub"].(string)
	email, _ := claims["email"].(string)

	redisKey := "user:cache:" + userID
	var cachedData struct {
		Status string   `json:"status"`
		Roles  []string `json:"roles"`
	}

	cacheHit := false
	cachedJSON, errCache := config.RedisClient.Get(redisCtx, redisKey).Result()
	if errCache == nil {
		if errUnmarshal := json.Unmarshal([]byte(cachedJSON), &cachedData); errUnmarshal == nil {
			cacheHit = true
		}
	}

	var status string
	var roleNames []string

	if cacheHit {
		status = cachedData.Status
		roleNames = cachedData.Roles
	} else {
		var user auth.User
		if err := config.DB.Select("status").Where("id = ?", userID).First(&user).Error; err != nil {
			return SendError(c, fiber.StatusUnauthorized, "User session invalid or deleted")
		}
		status = user.Status

		err = config.DB.
			Table("roles").
			Select("roles.role_name").
			Joins("INNER JOIN user_roles ON user_roles.role_id = roles.id").
			Where("user_roles.user_id = ?", userID).
			Pluck("role_name", &roleNames).Error
		if err != nil {
			roleNames = []string{"user"}
		}

		newData := map[string]interface{}{
			"status": status,
			"roles":  roleNames,
		}
		if newJSON, errMarshal := json.Marshal(newData); errMarshal == nil {
			config.RedisClient.Set(redisCtx, redisKey, newJSON, 10*time.Minute)
		}
	}

	if status != "active" {
		return SendError(c, fiber.StatusUnauthorized, fmt.Sprintf("Account status is '%s'. Please contact support.", status))
	}

	c.Locals("user_id", userID)
	c.Locals("email", email)
	c.Locals("roles", roleNames)
	c.Locals("sid", sid)

	return c.Next()
}

func RequireRole(allowedRoles ...string) fiber.Handler {
	return func(c fiber.Ctx) error {
		userRolesLocal := c.Locals("roles")
		if userRolesLocal == nil {
			return SendError(c, fiber.StatusForbidden, "Access denied: missing role claims")
		}

		var userRoles []string
		if rolesSlice, ok := userRolesLocal.([]interface{}); ok {
			for _, r := range rolesSlice {
				if rStr, ok := r.(string); ok {
					userRoles = append(userRoles, rStr)
				}
			}
		} else if rolesStringSlice, ok := userRolesLocal.([]string); ok {
			userRoles = rolesStringSlice
		} else {
			return SendError(c, fiber.StatusForbidden, "Access denied: invalid role claims format")
		}

		for _, allowedRole := range allowedRoles {
			for _, userRole := range userRoles {
				if userRole == allowedRole {
					return c.Next()
				}
			}
		}

		return SendError(c, fiber.StatusForbidden, "Access denied: insufficient permissions")
	}
}
