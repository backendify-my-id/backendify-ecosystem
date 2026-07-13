package payment

import (
	"errors"
	"time"

	"gorm.io/gorm"
)

type Transaction struct {
	ID             string    `gorm:"primaryKey;size:255"`
	OrderID        string    `gorm:"not null;size:255;index"`
	Amount         float64   `gorm:"not null"`
	Status         string    `gorm:"not null;size:50"` // PAID, PENDING, FAILED
	IdempotencyKey string    `gorm:"uniqueIndex;not null;size:255"`
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

type PaymentService struct {
	db *gorm.DB
}

func NewPaymentService(db *gorm.DB) *PaymentService {
	return &PaymentService{db: db}
}

// ProcessPayment processes a transaction with a unique idempotency key using GORM
func (s *PaymentService) ProcessPayment(idempotencyKey string, orderID string, amount float64) (*Transaction, error) {
	if idempotencyKey == "" {
		return nil, errors.New("idempotency key is required")
	}

	if s.db == nil {
		return nil, errors.New("database not initialized")
	}

	// 1. Idempotency Check: search by idempotency key
	var existing Transaction
	err := s.db.Where("idempotency_key = ?", idempotencyKey).First(&existing).Error
	if err == nil {
		return nil, errors.New("duplicate request: idempotency key already processed")
	}

	// 2. Process transaction
	txID := "tx_" + orderID
	tx := Transaction{
		ID:             txID,
		OrderID:        orderID,
		Amount:         amount,
		Status:         "PAID",
		IdempotencyKey: idempotencyKey,
	}

	if errCreate := s.db.Create(&tx).Error; errCreate != nil {
		return nil, errCreate
	}

	return &tx, nil
}
