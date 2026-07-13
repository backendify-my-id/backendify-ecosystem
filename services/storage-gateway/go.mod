module backendify-ecosystem/services/storage-gateway

go 1.21

require (
	backendify-ecosystem/services/shared v0.0.0
	github.com/joho/godotenv v1.5.1
	github.com/minio/minio-go/v7 v7.0.66
)

replace backendify-ecosystem/services/shared => ../shared
