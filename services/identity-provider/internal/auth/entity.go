package auth

import (
	"time"

	"github.com/google/uuid"
)

// --- GORM Models ---

type User struct {
	ID              uuid.UUID `gorm:"type:uuid;default:gen_random_uuid();primaryKey"`
	Email           string    `gorm:"type:varchar(255);uniqueIndex;not null"`
	PasswordHash    string    `gorm:"type:text;not null"`
	Status          string    `gorm:"type:varchar(20);default:'active'"` // active, banned, suspended
	IsEmailVerified bool      `gorm:"default:false"`
	MfaEnabled      bool      `gorm:"default:false"`
	MfaSecret       string    `gorm:"type:text"` // Encrypted
	LastLoginAt     *time.Time
	CreatedAt       time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt       time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	Profile         Profile   `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE;"`
}

type Profile struct {
	UserID    uuid.UUID `gorm:"type:uuid;primaryKey"`
	FullName  string    `gorm:"type:varchar(255)"`
	AvatarUrl string    `gorm:"type:text"`
	Bio       string    `gorm:"type:text"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

type Role struct {
	ID        int       `gorm:"primaryKey;autoIncrement"`
	RoleName  string    `gorm:"type:varchar(50);uniqueIndex;not null"` // admin, user, idp_support, developer
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

type UserRole struct {
	UserID    uuid.UUID `gorm:"type:uuid;primaryKey"`
	RoleID    int       `gorm:"primaryKey"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

type Client struct {
	ID               uuid.UUID  `gorm:"type:uuid;default:gen_random_uuid();primaryKey"`
	AppClientID      string     `gorm:"column:client_id;type:varchar(255);not null"`
	ClientName       string     `gorm:"type:varchar(255);not null"`
	ClientSecretHash string     `gorm:"type:text;not null"`
	IsPkceRequired   bool       `gorm:"default:true"`
	UserID           *uuid.UUID `gorm:"type:uuid;column:user_id;index"`
	CreatedAt        time.Time  `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt        time.Time  `gorm:"default:CURRENT_TIMESTAMP"`
}

type ClientRedirectUrl struct {
	ID        int       `gorm:"primaryKey;autoIncrement"`
	ClientID  uuid.UUID `gorm:"type:uuid"`
	Url       string    `gorm:"type:text;not null"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	Client    Client    `gorm:"constraint:OnDelete:CASCADE;"`
}

type Scope struct {
	ID          int       `gorm:"primaryKey;autoIncrement"`
	ScopeName   string    `gorm:"type:varchar(100);uniqueIndex;not null"`
	Description string    `gorm:"type:text"`
	CreatedAt   time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt   time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

type ClientScope struct {
	ClientID  uuid.UUID `gorm:"type:uuid;primaryKey"`
	ScopeID   int       `gorm:"primaryKey"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

type AuthorizationCode struct {
	Code                string    `gorm:"type:varchar(255);primaryKey"`
	UserID              uuid.UUID `gorm:"type:uuid"`
	ClientID            uuid.UUID `gorm:"type:uuid"`
	CodeChallenge       string    `gorm:"type:text"`
	CodeChallengeMethod string    `gorm:"type:varchar(20)"`
	Scope               string    `gorm:"type:text"`
	ExpiresAt           time.Time `gorm:"not null"`
	CreatedAt           time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt           time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	User                User      `gorm:"constraint:OnDelete:CASCADE;"`
	Client              Client    `gorm:"constraint:OnDelete:CASCADE;"`
}

type RefreshToken struct {
	ID        uuid.UUID  `gorm:"type:uuid;default:gen_random_uuid();primaryKey"`
	TokenHash string     `gorm:"type:text;uniqueIndex;not null"`
	UserID    uuid.UUID  `gorm:"type:uuid"`
	ClientID  *uuid.UUID `gorm:"type:uuid"`
	UserAgent string     `gorm:"type:text"`
	IpAddress string     `gorm:"type:varchar(45)"`
	ExpiresAt time.Time  `gorm:"not null"`
	Revoked   bool       `gorm:"default:false"`
	CreatedAt time.Time  `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time  `gorm:"default:CURRENT_TIMESTAMP"`
	User      User       `gorm:"constraint:OnDelete:CASCADE;"`
	Client    Client     `gorm:"constraint:OnDelete:CASCADE;"`
}

type UserAuthorization struct {
	ID        int       `gorm:"primaryKey;autoIncrement"`
	UserID    uuid.UUID `gorm:"type:uuid"`
	ClientID  uuid.UUID `gorm:"type:uuid"`
	ScopeID   int       `gorm:"primaryKey"`
	GrantedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	UpdatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	User      User      `gorm:"constraint:OnDelete:CASCADE;"`
	Client    Client    `gorm:"constraint:OnDelete:CASCADE;"`
	Scope     Scope     `gorm:"constraint:OnDelete:CASCADE;"`
}

type MfaBackupCode struct {
	ID        int       `gorm:"primaryKey;autoIncrement"`
	UserID    uuid.UUID `gorm:"type:uuid;not null"`
	CodeHash  string    `gorm:"type:text;not null"`
	Used      bool      `gorm:"default:false"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	User      User      `gorm:"constraint:OnDelete:CASCADE;"`
}

type LoginHistory struct {
	ID        uuid.UUID `gorm:"type:uuid;default:gen_random_uuid();primaryKey"`
	UserID    uuid.UUID `gorm:"type:uuid;not null"`
	IpAddress string    `gorm:"type:varchar(45)"`
	UserAgent string    `gorm:"type:text"`
	LoginAt   time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	User      User      `gorm:"constraint:OnDelete:CASCADE;"`
}

type AuditEvent struct {
	ID        uint      `gorm:"primaryKey;autoIncrement"`
	Timestamp time.Time `gorm:"default:CURRENT_TIMESTAMP"`
	ActorID   string    `gorm:"type:varchar(100)"`
	Action    string    `gorm:"type:varchar(100);not null"`
	EmailHash string    `gorm:"type:varchar(100)"`
	IpAddress string    `gorm:"type:varchar(45)"`
	UserAgent string    `gorm:"type:text"`
	Details   string    `gorm:"type:text"`
}

type Notification struct {
	ID        uint      `gorm:"primaryKey;autoIncrement" json:"id"`
	UserID    uuid.UUID `gorm:"type:uuid;not null" json:"user_id"`
	Text      string    `gorm:"type:text;not null" json:"text"`
	Unread    bool      `gorm:"default:true" json:"unread"`
	CreatedAt time.Time `gorm:"default:CURRENT_TIMESTAMP" json:"created_at"`
	User      User      `gorm:"constraint:OnDelete:CASCADE;" json:"-"`
}

// --- DTOs ---

type ClientDTO struct {
	ID             string   `json:"id"`
	AppClientID    string   `json:"client_id"`
	ClientName     string   `json:"client_name"`
	IsPkceRequired bool     `json:"is_pkce_required"`
	RedirectURLs   []string `json:"redirect_urls"`
	UserID         *string  `json:"user_id"`
	CreatedAt      string   `json:"created_at"`
}

type AdminUserDTO struct {
	ID              string   `json:"id"`
	Email           string   `json:"email"`
	FullName        string   `json:"full_name"`
	AvatarUrl       string   `json:"avatar_url"`
	Status          string   `json:"status"`
	IsEmailVerified bool     `json:"is_email_verified"`
	MfaEnabled      bool     `json:"mfa_enabled"`
	Roles           []string `json:"roles"`
	CreatedAt       string   `json:"created_at"`
}

type CachedSession struct {
	TokenHash string    `json:"token_hash"`
	UserID    string    `json:"user_id"`
	Email     string    `json:"email"`
	ClientID  *string   `json:"client_id,omitempty"`
	UserAgent string    `json:"user_agent"`
	IpAddress string    `json:"ip_address"`
	ExpiresAt time.Time `json:"expires_at"`
	Revoked   bool      `json:"revoked"`
}

type AuditLogsResponse struct {
	Logs       []AuditEvent `json:"logs"`
	Total      int64        `json:"total"`
	Page       int          `json:"page"`
	Limit      int          `json:"limit"`
	TotalPages int          `json:"total_pages"`
}
