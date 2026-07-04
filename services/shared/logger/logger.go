package logger

import (
	"encoding/json"
	"fmt"
	"time"
)

// LogLevel represents severity.
type LogLevel string

const (
	LevelInfo  LogLevel = "INFO"
	LevelWarn  LogLevel = "WARN"
	LevelError LogLevel = "ERROR"
)

// LogPayload represents structured log payload.
type LogPayload struct {
	Timestamp string   `json:"timestamp"`
	Level     LogLevel `json:"level"`
	Service   string   `json:"service"`
	Message   string   `json:"message"`
}

// Logger structure.
type Logger struct {
	serviceName string
}

// New creates a new structured logger.
func New(serviceName string) *Logger {
	return &Logger{serviceName: serviceName}
}

// Log writes structured JSON log.
func (l *Logger) Log(level LogLevel, message string) {
	payload := LogPayload{
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Level:     level,
		Service:   l.serviceName,
		Message:   message,
	}

	bytes, err := json.Marshal(payload)
	if err != nil {
		fmt.Printf(`{"level":"ERROR","message":"Failed to marshal log: %v"}`+"\n", err)
		return
	}
	fmt.Println(string(bytes))
}

// Info logs info message.
func (l *Logger) Info(format string, v ...interface{}) {
	l.Log(LevelInfo, fmt.Sprintf(format, v...))
}

// Warn logs warning message.
func (l *Logger) Warn(format string, v ...interface{}) {
	l.Log(LevelWarn, fmt.Sprintf(format, v...))
}

// Error logs error message.
func (l *Logger) Error(format string, v ...interface{}) {
	l.Log(LevelError, fmt.Sprintf(format, v...))
}
