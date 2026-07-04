package main

import (
	"encoding/json"
	"fmt"
	"net/http"

	"backendify-ecosystem/services/payment-gateway/internal/payment"
	"backendify-ecosystem/services/shared/config"
	"backendify-ecosystem/services/shared/logger"
)

type PayRequest struct {
	OrderID string  `json:"order_id"`
	Amount  float64 `json:"amount"`
}

func main() {
	log := logger.New("payment-gateway")
	log.Info("Starting Payment Gateway Service...")

	port := config.GetEnv("PORT", "8083")
	paymentService := payment.NewPaymentService()

	// HTTP Handler for payment processing
	http.HandleFunc("/api/payment/pay", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method != http.MethodPost {
			w.WriteHeader(http.StatusMethodNotAllowed)
			w.Write([]byte(`{"error": "method not allowed"}`))
			return
		}

		idempotencyKey := r.Header.Get("X-Idempotency-Key")
		if idempotencyKey == "" {
			w.WriteHeader(http.StatusBadRequest)
			w.Write([]byte(`{"error": "missing X-Idempotency-Key header"}`))
			return
		}

		var req PayRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			w.Write([]byte(`{"error": "invalid request body"}`))
			return
		}

		tx, err := paymentService.ProcessPayment(idempotencyKey, req.OrderID, req.Amount)
		if err != nil {
			log.Warn("Payment processing failed: %v", err)
			w.WriteHeader(http.StatusConflict)
			w.Write([]byte(fmt.Sprintf(`{"error": "%s"}`, err.Error())))
			return
		}

		log.Info("Successfully processed payment for order %s. Tx ID: %s", req.OrderID, tx.ID)
		w.WriteHeader(http.StatusOK)
		json.NewEncoder(w).Encode(tx)
	})

	serverAddr := fmt.Sprintf(":%s", port)
	log.Info("Payment Gateway Server listening on %s", serverAddr)
	if err := http.ListenAndServe(serverAddr, nil); err != nil {
		log.Error("Failed to start server: %v", err)
	}
}
