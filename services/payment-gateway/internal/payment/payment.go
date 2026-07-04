package payment

import (
	"errors"
	"sync"
	"time"
)

type Transaction struct {
	ID        string    `json:"id"`
	OrderID   string    `json:"order_id"`
	Amount    float64   `json:"amount"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"created_at"`
}

type PaymentService struct {
	mu           sync.Mutex
	transactions map[string]Transaction
	idempotency  map[string]bool
}

func NewPaymentService() *PaymentService {
	return &PaymentService{
		transactions: make(map[string]Transaction),
		idempotency:  make(map[string]bool),
	}
}

// ProcessPayment processes a transaction with a unique idempotency key
func (s *PaymentService) ProcessPayment(idempotencyKey string, orderID string, amount float64) (*Transaction, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if idempotencyKey == "" {
		return nil, errors.New("idempotency key is required")
	}

	// Idempotency check
	if _, exists := s.idempotency[idempotencyKey]; exists {
		return nil, errors.New("duplicate request: idempotency key already processed")
	}

	s.idempotency[idempotencyKey] = true

	// Simulate payment success
	txID := "tx_" + orderID
	tx := Transaction{
		ID:        txID,
		OrderID:   orderID,
		Amount:    amount,
		Status:    "PAID",
		CreatedAt: time.Now(),
	}

	s.transactions[txID] = tx
	return &tx, nil
}
