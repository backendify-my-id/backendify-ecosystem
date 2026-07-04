package worker

import (
	"context"
	"log"
	"strconv"
	"strings"
	"time"

	"backendify-ecosystem/services/api-gateway/internal/db"
	"backendify-ecosystem/services/api-gateway/internal/models"
	"gorm.io/gorm"
)

// StartQuotaSyncWorker spins up a background goroutine to periodically sync Redis quota counters to PostgreSQL
func StartQuotaSyncWorker(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	go func() {
		for {
			select {
			case <-ticker.C:
				syncQuotas()
			case <-ctx.Done():
				ticker.Stop()
				log.Println("Stopping Quota Sync Worker...")
				return
			}
		}
	}()
	log.Printf("Quota Sync Worker started with interval of %v", interval)
}

func syncQuotas() {
	if db.Redis == nil || db.DB == nil {
		return
	}

	ctx := context.Background()
	// Find all quota keys matching "quota:*:*"
	keys, err := db.Redis.Keys(ctx, "quota:*:*").Result()
	if err != nil {
		log.Printf("Worker Error: Failed to scan keys from Redis: %v", err)
		return
	}

	for _, key := range keys {
		parts := strings.Split(key, ":")
		if len(parts) != 3 {
			continue
		}

		consumerID := parts[1]
		monthYear := parts[2]

		valStr, err := db.Redis.Get(ctx, key).Result()
		if err != nil {
			continue
		}

		totalHits, err := strconv.ParseInt(valStr, 10, 64)
		if err != nil {
			continue
		}

		// Perform database transaction upsert
		err = db.DB.Transaction(func(tx *gorm.DB) error {
			var hit models.UsageHit
			err := tx.Where("consumer_id = ? AND month_year = ?", consumerID, monthYear).First(&hit).Error
			if err == nil {
				// Update existing
				hit.TotalHits = totalHits
				hit.UpdatedAt = time.Now()
				return tx.Save(&hit).Error
			} else if err == gorm.ErrRecordNotFound {
				// Insert new
				newHit := models.UsageHit{
					ConsumerID: consumerID,
					MonthYear:  monthYear,
					TotalHits:  totalHits,
					UpdatedAt:  time.Now(),
				}
				return tx.Create(&newHit).Error
			}
			return err
		})

		if err != nil {
			log.Printf("Worker Error: Failed to sync quota for Consumer %s: %v", consumerID, err)
		}
	}
}
