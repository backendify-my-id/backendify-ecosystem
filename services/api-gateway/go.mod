module backendify-ecosystem/services/api-gateway

go 1.21

require (
	backendify-ecosystem/services/shared v0.0.0
	github.com/golang-jwt/jwt/v5 v5.2.1
	github.com/google/uuid v1.6.0
	github.com/hashicorp/consul/api v1.28.2
	github.com/joho/godotenv v1.5.1
	github.com/redis/go-redis/v9 v9.5.1
	gorm.io/driver/postgres v1.5.7
	gorm.io/gorm v1.25.7
)

replace backendify-ecosystem/services/shared => ../shared
