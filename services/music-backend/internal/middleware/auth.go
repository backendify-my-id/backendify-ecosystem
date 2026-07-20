package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
)

// AuthRequired ensures that the X-Consumer-ID header is present and valid
func AuthRequired() fiber.Handler {
	return func(c fiber.Ctx) error {
		consumerID := c.Get("X-Consumer-ID")
		if consumerID == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "Unauthorized: Missing user consumer context from Gateway",
			})
		}

		userUUID, err := uuid.Parse(consumerID)
		if err != nil {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "Unauthorized: Invalid user consumer context",
			})
		}

		// Store user UUID in locals context for handler access
		c.Locals("userID", userUUID)
		c.Locals("userRole", c.Get("X-Consumer-Role"))
		c.Locals("userTier", c.Get("X-Consumer-Tier"))

		return c.Next()
	}
}

// AdminOnly checks if the authenticated user has the 'admin' role
func AdminOnly() fiber.Handler {
	return func(c fiber.Ctx) error {
		role := c.Locals("userRole").(string)
		roles := strings.Split(role, ",")
		isAdmin := false
		for _, r := range roles {
			if strings.TrimSpace(strings.ToLower(r)) == "admin" {
				isAdmin = true
				break
			}
		}

		if !isAdmin {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "Forbidden: Administrator role required to access this resource",
			})
		}

		return c.Next()
	}
}
