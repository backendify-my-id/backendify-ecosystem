module backendify-ecosystem/services/identity-provider

go 1.21

require (
	backendify-ecosystem/services/shared v0.0.0
	github.com/gofiber/contrib/v3/websocket v1.1.4
	github.com/gofiber/fiber/v3 v3.0.0-beta.2
	github.com/gofiber/utils/v2 v2.0.0-beta.4
	github.com/golang-jwt/jwt/v5 v5.2.1
	github.com/google/uuid v1.6.0
	github.com/joho/godotenv v1.5.1
	github.com/pquerna/otp v1.4.0
	github.com/redis/go-redis/v9 v9.5.1
	golang.org/x/crypto v0.21.0
	gorm.io/driver/postgres v1.5.7
	gorm.io/gorm v1.25.7
)

replace backendify-ecosystem/services/shared => ../shared
