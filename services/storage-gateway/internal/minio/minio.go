package minio

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

type StorageService struct {
	client *minio.Client
}

func NewStorageService(endpoint, accessKey, secretKey string, ssl bool) *StorageService {
	client, err := minio.New(endpoint, &minio.Options{
		Creds:  credentials.NewStaticV4(accessKey, secretKey, ""),
		Secure: ssl,
	})
	if err != nil {
		log.Printf("Warning: Failed to initialize MinIO Client: %v", err)
	} else {
		log.Println("Initialized MinIO Client successfully.")

		// Auto-create default bucket if not exists
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		bucketName := "backendify-media"
		exists, errBucket := client.BucketExists(ctx, bucketName)
		if errBucket == nil {
			if !exists {
				errCreate := client.MakeBucket(ctx, bucketName, minio.MakeBucketOptions{})
				if errCreate != nil {
					log.Printf("Warning: Failed to create default bucket %s: %v", bucketName, errCreate)
				} else {
					log.Printf("Successfully created default MinIO S3 bucket: %s", bucketName)
				}
			}
			
			// Set public read-only policy for anonymous downloads (images/media rendering)
			policy := `{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"AWS":["*"]},"Action":["s3:GetObject"],"Resource":["arn:aws:s3:::` + bucketName + `/*"]}]}`
			errPolicy := client.SetBucketPolicy(ctx, bucketName, policy)
			if errPolicy != nil {
				log.Printf("Warning: Failed to apply public read-only policy to bucket %s: %v", bucketName, errPolicy)
			} else {
				log.Printf("Successfully applied public read-only policy to bucket: %s", bucketName)
			}
		} else if errBucket != nil {
			log.Printf("Warning: Failed to check if bucket %s exists: %v", bucketName, errBucket)
		}
	}

	return &StorageService{client: client}
}

// GeneratePresignedURL generates a real S3 presigned PUT URL for upload
func (s *StorageService) GeneratePresignedURL(bucketName, objectName string, expires time.Duration) (string, error) {
	if s.client == nil {
		return "", fmt.Errorf("minio client not initialized")
	}

	ctx := context.Background()

	// Generate a Presigned PUT URL for browser uploads
	presignedURL, err := s.client.PresignedPutObject(ctx, bucketName, objectName, expires)
	if err != nil {
		return "", err
	}

	return presignedURL.String(), nil
}

// ObjectInfo represents structured object metadata returned to the admin console
type ObjectInfo struct {
	Key          string    `json:"key"`
	Size         int64     `json:"size"`
	LastModified time.Time `json:"last_modified"`
}

// ListObjects retrieves all objects metadata recursively from a given bucket
func (s *StorageService) ListObjects(bucketName string) ([]ObjectInfo, error) {
	if s.client == nil {
		return nil, fmt.Errorf("minio client not initialized")
	}

	ctx := context.Background()
	opts := minio.ListObjectsOptions{
		Recursive: true,
	}

	var objects []ObjectInfo
	for object := range s.client.ListObjects(ctx, bucketName, opts) {
		if object.Err != nil {
			return nil, object.Err
		}
		objects = append(objects, ObjectInfo{
			Key:          object.Key,
			Size:         object.Size,
			LastModified: object.LastModified,
		})
	}

	if objects == nil {
		objects = []ObjectInfo{}
	}

	return objects, nil
}

// GetObject retrieves the raw object stream from a given bucket
func (s *StorageService) GetObject(bucketName, objectName string) (*minio.Object, error) {
	if s.client == nil {
		return nil, fmt.Errorf("minio client not initialized")
	}

	ctx := context.Background()
	return s.client.GetObject(ctx, bucketName, objectName, minio.GetObjectOptions{})
}

// RemoveObject deletes a single object from a given bucket
func (s *StorageService) RemoveObject(bucketName, objectName string) error {
	if s.client == nil {
		return fmt.Errorf("minio client not initialized")
	}

	ctx := context.Background()
	return s.client.RemoveObject(ctx, bucketName, objectName, minio.RemoveObjectOptions{})
}
