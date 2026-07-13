module backendify-ecosystem/services/payment-gateway

go 1.21

require (
	backendify-ecosystem/services/shared v0.0.0
	github.com/joho/godotenv v1.5.1
	gorm.io/driver/postgres v1.5.7
	gorm.io/gorm v1.25.7
)

replace backendify-ecosystem/services/shared => ../shared
