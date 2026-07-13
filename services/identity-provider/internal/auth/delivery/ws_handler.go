package delivery

import (
	"context"
	"encoding/json"
	"log"
	"math/rand"
	"sync"
	"time"

	"backendify-ecosystem/services/identity-provider/internal/config"
	"github.com/gofiber/contrib/v3/websocket"
)

type TelemetryPayload struct {
	Requests int `json:"requests"`
	Sessions int `json:"sessions"`
}

type WsClient struct {
	Conn *websocket.Conn
	mu   sync.Mutex
}

func (c *WsClient) Write(messageType int, data []byte) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.Conn.WriteMessage(messageType, data)
}

type WsHub struct {
	clients    map[*WsClient]bool
	register   chan *WsClient
	unregister chan *WsClient
	mu         sync.Mutex
}

var Hub = &WsHub{
	clients:    make(map[*WsClient]bool),
	register:   make(chan *WsClient),
	unregister: make(chan *WsClient),
}

func init() {
	go Hub.Run()
}

func (h *WsHub) Run() {
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()

	// Subscribe to Redis Pub/Sub for API Gateway logs
	if config.RedisClient != nil {
		go func() {
			pubsub := config.RedisClient.Subscribe(context.Background(), "gateway:logs")
			defer pubsub.Close()

			ch := pubsub.Channel()
			for msg := range ch {
				h.mu.Lock()
				sessionsCount := len(h.clients)
				if sessionsCount > 0 {
					payload := map[string]interface{}{
						"type":    "log",
						"service": "gateway",
						"msg":     msg.Payload,
					}
					bytes, err := json.Marshal(payload)
					if err == nil {
						for client := range h.clients {
							_ = client.Write(websocket.TextMessage, bytes)
						}
					}
				}
				h.mu.Unlock()
			}
		}()
	}

	// Seed random
	rSource := rand.NewSource(time.Now().UnixNano())
	rGen := rand.New(rSource)

	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			sessionsCount := len(h.clients)
			h.mu.Unlock()
			log.Printf("WebSocket client connected. Active sessions: %d", sessionsCount)

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				_ = client.Conn.Close()
			}
			sessionsCount := len(h.clients)
			h.mu.Unlock()
			log.Printf("WebSocket client disconnected. Active sessions: %d", sessionsCount)

		case <-ticker.C:
			h.mu.Lock()
			sessionsCount := len(h.clients)
			if sessionsCount > 0 {
				requests := rGen.Intn(25) + 5
				payload := TelemetryPayload{
					Requests: requests,
					Sessions: sessionsCount,
				}
				bytes, err := json.Marshal(payload)
				if err == nil {
					for client := range h.clients {
						err := client.Write(websocket.TextMessage, bytes)
						if err != nil {
							log.Printf("WebSocket write error: %v", err)
							go func(c *WsClient) {
								h.unregister <- c
							}(client)
						}
					}
				}
			}
			h.mu.Unlock()
		}
	}
}

func HandleWebSocket(c *websocket.Conn) {
	client := &WsClient{Conn: c}
	Hub.register <- client

	defer func() {
		Hub.unregister <- client
	}()

	for {
		_, _, err := c.ReadMessage()
		if err != nil {
			break
		}
	}
}
