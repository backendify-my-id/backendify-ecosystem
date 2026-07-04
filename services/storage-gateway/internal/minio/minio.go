package minio

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"
)

type StorageService struct {
	endpoint        string
	accessKeyID     string
	secretAccessKey string
	useSSL          bool
}

func NewStorageService(endpoint, accessKey, secretKey string, ssl bool) *StorageService {
	return &StorageService{
		endpoint:        endpoint,
		accessKeyID:     accessKey,
		secretAccessKey: secretKey,
		useSSL:          ssl,
	}
}

// GeneratePresignedURL creates a mock signed URL for minio access
func (s *StorageService) GeneratePresignedURL(bucketName, objectName string, expires time.Duration) (string, error) {
	expiryTime := time.Now().Add(expires).Unix()
	
	protocol := "http"
	if s.useSSL {
		protocol = "https"
	}

	unsignedURL := fmt.Sprintf("%s://%s/%s/%s?expires=%d&access_key=%s", 
		protocol, s.endpoint, bucketName, objectName, expiryTime, s.accessKeyID)

	// Create HMAC signature of URL to prevent tampering
	h := hmac.New(sha256.New, []byte(s.secretAccessKey))
	h.Write([]byte(unsignedURL))
	signature := hex.EncodeToString(h.Sum(nil))

	signedURL := fmt.Sprintf("%s&signature=%s", unsignedURL, signature)
	return signedURL, nil
}
