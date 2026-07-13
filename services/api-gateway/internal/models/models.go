package models

import (
	"time"

	"gorm.io/gorm"
)

// Consumer represents a developer/client using the API gateway
type Consumer struct {
	ID        string         `gorm:"primaryKey;type:uuid;default:gen_random_uuid()"`
	Email     string         `gorm:"uniqueIndex;not null;size:255"`
	Tier      string         `gorm:"default:'free';size:50"` // e.g. free, pro, enterprise
	CreatedAt time.Time
	UpdatedAt time.Time
	DeletedAt gorm.DeletedAt `gorm:"index"`

	APIKeys []APIKey `gorm:"foreignKey:ConsumerID"`
}

// APIKey represents credentials assigned to a consumer for external access
type APIKey struct {
	Key        string    `gorm:"primaryKey;size:255"`
	ConsumerID string    `gorm:"type:uuid;not null;index"`
	IsActive   bool      `gorm:"default:true"`
	Scopes     string    `gorm:"type:text;default:'*'"` // e.g. read:profile,write:payment or '*'
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

// SubscriptionPlan defines limits for rate limiting and monthly volume per tier
type SubscriptionPlan struct {
	Tier            string `gorm:"primaryKey;size:50"`
	RateLimitPerMin int64  `gorm:"not null;default:60"`
	QuotaPerMonth   int64  `gorm:"not null;default:10000"`
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

// UsageHit tracks historical volume hits synced from Redis
type UsageHit struct {
	ID         uint      `gorm:"primaryKey;autoIncrement"`
	ConsumerID string    `gorm:"type:uuid;not null;index"`
	MonthYear  string    `gorm:"size:20;not null;index:idx_cons_month,unique"` // format: "07_2026"
	TotalHits  int64     `gorm:"not null;default:0"`
	UpdatedAt  time.Time
}

// GatewayRoute represents dynamic routes managed by the Gateway
type GatewayRoute struct {
	ID           uint      `gorm:"primaryKey;autoIncrement"`
	Prefix       string    `gorm:"uniqueIndex;not null;size:255"`
	Target       string    `gorm:"not null;size:255"`
	ServiceName  string    `gorm:"size:255"`
	CanaryTarget string    `gorm:"size:255"`
	CanaryWeight int       `gorm:"default:0"`
	CreatedAt    time.Time
	UpdatedAt    time.Time
}
