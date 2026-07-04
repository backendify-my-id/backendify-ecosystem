package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"backendify-ecosystem/services/shared/config"
	"backendify-ecosystem/services/shared/logger"
	"backendify-ecosystem/services/storage-gateway/internal/minio"
)

type PresignRequest struct {
	BucketName string `json:"bucket"`
	ObjectName string `json:"object"`
}

func main() {
	log := logger.New("storage-gateway")
	log.Info("Starting Storage Gateway Service...")

	endpoint := config.GetEnv("MINIO_ENDPOINT", "localhost:9000")
	accessKey := config.GetEnv("MINIO_ACCESS_KEY", "minioadmin")
	secretKey := config.GetEnv("MINIO_SECRET_KEY", "minioadminpassword")
	useSSL := config.GetEnvBool("MINIO_USE_SSL", false)
	port := config.GetEnv("PORT", "8082")

	storage := minio.NewStorageService(endpoint, accessKey, secretKey, useSSL)

	// API Handler for Presigned URLs
	http.HandleFunc("/api/storage/presigned", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			w.Write([]byte(`{"error": "method not allowed"}`))
			return
		}

		var req PresignRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			w.Write([]byte(`{"error": "invalid request body"}`))
			return
		}

		if req.BucketName == "" || req.ObjectName == "" {
			w.WriteHeader(http.StatusBadRequest)
			w.Write([]byte(`{"error": "bucket and object names are required"}`))
			return
		}

		url, err := storage.GeneratePresignedURL(req.BucketName, req.ObjectName, 15*time.Minute)
		if err != nil {
			log.Error("Failed to generate presigned URL: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			w.Write([]byte(`{"error": "internal error generating URL"}`))
			return
		}

		log.Info("Generated presigned URL for bucket: %s, object: %s", req.BucketName, req.ObjectName)
		w.Write([]byte(fmt.Sprintf(`{"url": "%s"}`, url)))
	})

	serverAddr := fmt.Sprintf(":%s", port)
	log.Info("Storage Gateway Server listening on %s", serverAddr)
	if err := http.ListenAndServe(serverAddr, nil); err != nil {
		log.Error("Failed to start server: %v", err)
	}
}
