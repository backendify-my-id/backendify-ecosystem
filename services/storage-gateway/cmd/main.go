package main

import (
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net/http"
	"path/filepath"
	"time"

	"backendify-ecosystem/services/shared/config"
	"backendify-ecosystem/services/shared/logger"
	"backendify-ecosystem/services/storage-gateway/internal/minio"
	"github.com/joho/godotenv"
)

type PresignRequest struct {
	BucketName string `json:"bucket"`
	ObjectName string `json:"object"`
}

func main() {
	_ = godotenv.Load()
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

	// HTTP Handler for listing objects
	http.HandleFunc("/api/storage/objects", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method != http.MethodGet {
			w.WriteHeader(http.StatusMethodNotAllowed)
			w.Write([]byte(`{"error": "method not allowed"}`))
			return
		}

		bucketName := config.GetEnv("MINIO_DEFAULT_BUCKET", "backendify-media")
		objects, err := storage.ListObjects(bucketName)
		if err != nil {
			log.Error("Failed to list objects: %v", err)
			w.WriteHeader(http.StatusInternalServerError)
			w.Write([]byte(`{"error": "failed to list objects"}`))
			return
		}

		json.NewEncoder(w).Encode(objects)
	})

	// HTTP Handler to serve/stream files directly via custom proxy URL
	http.HandleFunc("/api/storage/files/", func(w http.ResponseWriter, r *http.Request) {
		// Enable CORS for frontend asset rendering
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "*")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		if r.Method != http.MethodGet {
			w.WriteHeader(http.StatusMethodNotAllowed)
			w.Write([]byte(`{"error": "method not allowed"}`))
			return
		}

		filename := r.URL.Path[len("/api/storage/files/"):]
		if filename == "" {
			w.WriteHeader(http.StatusBadRequest)
			w.Write([]byte(`{"error": "filename is required"}`))
			return
		}

		bucketName := config.GetEnv("MINIO_DEFAULT_BUCKET", "backendify-media")
		object, err := storage.GetObject(bucketName, filename)
		if err != nil {
			log.Error("Failed to fetch object %s: %v", filename, err)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "file not found"}`))
			return
		}
		defer object.Close()

		stat, err := object.Stat()
		if err != nil {
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte(`{"error": "file not found or unreadable"}`))
			return
		}

		contentType := mime.TypeByExtension(filepath.Ext(filename))
		if contentType == "" {
			contentType = stat.ContentType
		}
		if contentType == "" {
			contentType = "application/octet-stream"
		}

		w.Header().Set("Content-Type", contentType)
		w.Header().Set("Content-Length", fmt.Sprintf("%d", stat.Size))
		w.Header().Set("Cache-Control", "public, max-age=31536000") // 1 year client cache

		if _, err := io.Copy(w, object); err != nil {
			log.Error("Error streaming file %s: %v", filename, err)
		}
	})

	serverAddr := fmt.Sprintf(":%s", port)
	log.Info("Storage Gateway Server listening on %s", serverAddr)
	if err := http.ListenAndServe(serverAddr, nil); err != nil {
		log.Error("Failed to start server: %v", err)
	}
}
