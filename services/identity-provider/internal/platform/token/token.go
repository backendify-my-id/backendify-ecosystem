package token

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

type TokenPayload struct {
	UserID    string `json:"user_id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	ExpiresAt int64  `json:"exp"`
}

type TokenService struct {
	secret []byte
}

func NewTokenService(secretKey string) *TokenService {
	return &TokenService{
		secret: []byte(secretKey),
	}
}

// GenerateToken generates a signed signature token resembling a JWT (Header.Payload.Signature)
func (s *TokenService) GenerateToken(userID, email, role string) (string, error) {
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))
	
	payloadObj := TokenPayload{
		UserID:    userID,
		Email:     email,
		Role:      role,
		ExpiresAt: time.Now().Add(24 * time.Hour).Unix(),
	}

	payloadBytes, err := json.Marshal(payloadObj)
	if err != nil {
		return "", err
	}
	payload := base64.RawURLEncoding.EncodeToString(payloadBytes)

	unsignedToken := fmt.Sprintf("%s.%s", header, payload)
	
	// Create signature
	h := hmac.New(sha256.New, s.secret)
	h.Write([]byte(unsignedToken))
	signature := base64.RawURLEncoding.EncodeToString(h.Sum(nil))

	return fmt.Sprintf("%s.%s", unsignedToken, signature), nil
}

// VerifyToken verifies token validity
func (s *TokenService) VerifyToken(tokenString string) (*TokenPayload, error) {
	parts := strings.Split(tokenString, ".")
	if len(parts) != 3 {
		return nil, errors.New("invalid token format")
	}

	unsignedToken := parts[0] + "." + parts[1]
	signatureBytes, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return nil, errors.New("invalid signature encoding")
	}

	// Verify signature
	h := hmac.New(sha256.New, s.secret)
	h.Write([]byte(unsignedToken))
	expectedSignature := h.Sum(nil)

	if !hmac.Equal(signatureBytes, expectedSignature) {
		return nil, errors.New("signature verification failed")
	}

	// Decode payload
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, errors.New("failed to decode payload")
	}

	var payload TokenPayload
	if err := json.Unmarshal(payloadBytes, &payload); err != nil {
		return nil, err
	}

	if time.Now().Unix() > payload.ExpiresAt {
		return nil, errors.New("token expired")
	}

	return &payload, nil
}
