package config

import (
	"os"

	"backendify-ecosystem/services/shared/config"
)

type Config struct {
	AppName     string
	AppPort     string
	AppURL      string
	AppSecret   string
	FrontendURL string
	CorsOrigin  string
	TrustProxy  bool
}

func LoadConfig() *Config {
	return &Config{
		AppName:     config.GetEnv("APP_NAME", "Backendify Identity Provider"),
		AppPort:     config.GetEnv("APP_PORT", "8600"),
		AppURL:      config.GetEnv("APP_URL", "http://localhost:8600"),
		AppSecret:   config.GetEnv("APP_SECRET", "super-secret-key-backendify"),
		FrontendURL: config.GetEnv("FRONTEND_URL", "http://localhost:7501"),
		CorsOrigin:  config.GetEnv("CORS_ORIGIN", "*"),
		TrustProxy:  config.GetEnvBool("TRUST_PROXY", true),
	}
}

func GetEnv(key, fallback string) string {
	if val, ok := os.LookupEnv(key); ok {
		return val
	}
	return fallback
}
