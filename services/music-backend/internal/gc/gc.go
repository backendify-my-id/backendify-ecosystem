package gc

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"backendify-ecosystem/services/music-backend/internal/db"
	"backendify-ecosystem/services/music-backend/internal/models"
)

type S3Object struct {
	Key          string    `json:"key"`
	Size         int64     `json:"size"`
	LastModified time.Time `json:"last_modified"`
}

type RemoveRequest struct {
	BucketName string `json:"bucket"`
	ObjectName string `json:"object"`
}

// StartGarbageCollector launches the S3 media asset garbage collection routine
func StartGarbageCollector(ctx context.Context) {
	fmt.Println("[GC] Starting S3 Media Asset Garbage Collector...")
	
	// Run GC immediately on startup (with 10s delay to allow services to start)
	go func() {
		select {
		case <-time.After(10 * time.Second):
			runGC()
		case <-ctx.Done():
			return
		}
	}()

	ticker := time.NewTicker(24 * time.Hour)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			fmt.Println("[GC] Stopping Garbage Collector...")
			return
		case <-ticker.C:
			runGC()
		}
	}
}

func runGC() {
	fmt.Println("[GC] Running Garbage Collection sweep...")

	// 1. Gather all referenced URLs from DB (including soft-deleted)
	var audioURLs []string
	if err := db.DB.Unscoped().Model(&models.Song{}).Pluck("audio_url", &audioURLs).Error; err != nil {
		fmt.Printf("[GC] Error fetching audio URLs: %v\n", err)
		return
	}

	var albumCovers []string
	if err := db.DB.Unscoped().Model(&models.Album{}).Pluck("cover_url", &albumCovers).Error; err != nil {
		fmt.Printf("[GC] Error fetching album covers: %v\n", err)
		return
	}

	var playlistCovers []string
	if err := db.DB.Unscoped().Model(&models.Playlist{}).Pluck("cover_url", &playlistCovers).Error; err != nil {
		fmt.Printf("[GC] Error fetching playlist covers: %v\n", err)
		return
	}

	// Build a fast lookup map of referenced file paths/keys
	referencedKeys := make(map[string]bool)
	for _, url := range append(audioURLs, append(albumCovers, playlistCovers...)...) {
		if url == "" {
			continue
		}
		// Extract object key from URL. Example:
		// http://localhost:8601/api/storage/files/songs/123.mp3 -> songs/123.mp3
		parts := strings.Split(url, "/api/storage/files/")
		if len(parts) > 1 {
			referencedKeys[parts[1]] = true
		}
	}

	// 2. Fetch all S3 objects from Storage Gateway
	resp, err := http.Get("http://localhost:8082/api/storage/objects")
	if err != nil {
		fmt.Printf("[GC] Error querying Storage Gateway objects: %v\n", err)
		return
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		fmt.Printf("[GC] Storage Gateway returned error status: %d\n", resp.StatusCode)
		return
	}

	var objects []S3Object
	if err := json.NewDecoder(resp.Body).Decode(&objects); err != nil {
		fmt.Printf("[GC] Error parsing S3 objects JSON: %v\n", err)
		return
	}

	// 3. Compare S3 objects with DB records
	purgedCount := 0
	for _, obj := range objects {
		// Only check folders managed by music-backend: songs/ and covers/
		if !strings.HasPrefix(obj.Key, "songs/") && !strings.HasPrefix(obj.Key, "covers/") {
			continue
		}

		// Skip if it is referenced
		if referencedKeys[obj.Key] {
			continue
		}

		// Safety check: Skip files uploaded less than 2 hours ago
		if time.Since(obj.LastModified) < 2*time.Hour {
			continue
		}

		// Object is orphaned! Delete it.
		fmt.Printf("[GC] Found orphaned object: %s (Size: %d bytes, Age: %s). Purging...\n", 
			obj.Key, obj.Size, time.Since(obj.LastModified).Round(time.Minute))

		delPayload := RemoveRequest{
			BucketName: "backendify-media",
			ObjectName: obj.Key,
		}
		body, _ := json.Marshal(delPayload)

		req, err := http.NewRequest("DELETE", "http://localhost:8082/api/storage/objects", bytes.NewBuffer(body))
		if err != nil {
			fmt.Printf("[GC] Error creating delete request for %s: %v\n", obj.Key, err)
			continue
		}
		req.Header.Set("Content-Type", "application/json")

		delResp, err := http.DefaultClient.Do(req)
		if err != nil {
			fmt.Printf("[GC] Error executing delete request for %s: %v\n", obj.Key, err)
			continue
		}
		delResp.Body.Close()

		if delResp.StatusCode == http.StatusOK {
			purgedCount++
		} else {
			fmt.Printf("[GC] Delete request failed for %s, status: %d\n", obj.Key, delResp.StatusCode)
		}
	}

	fmt.Printf("[GC] Sweep complete. Purged %d orphaned S3 objects.\n", purgedCount)
}
