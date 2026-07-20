package auth

import (
	"context"
	"time"

	"github.com/google/uuid"
)

type Repository interface {
	// User
	FindUserByEmail(ctx context.Context, email string) (*User, error)
	FindUserByID(ctx context.Context, id uuid.UUID) (*User, error)
	CreateUser(ctx context.Context, user *User, defaultRole string) error
	UpdateUser(ctx context.Context, user *User) error
	DeleteUser(ctx context.Context, id uuid.UUID) error
	GetUsers(ctx context.Context) ([]User, error)

	// Roles
	GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error)
	UpdateUserRole(ctx context.Context, userID uuid.UUID, roleID int, assign bool, removeAdmin bool, adminRoleID int) error
	FindRoleByName(ctx context.Context, name string) (*Role, error)

	// Profile
	GetUserProfile(ctx context.Context, userID uuid.UUID) (*Profile, error)
	UpdateUserProfile(ctx context.Context, profile *Profile) error

	// Clients
	FindClientByID(ctx context.Context, id uuid.UUID) (*Client, error)
	FindClientByAppID(ctx context.Context, clientID string) (*Client, error)
	GetClients(ctx context.Context, ownerID string) ([]Client, error)
	CreateClient(ctx context.Context, client *Client, redirectUrls []string) error
	UpdateClient(ctx context.Context, client *Client, redirectUrls []string) error
	DeleteClient(ctx context.Context, id uuid.UUID) error
	FindRedirectURL(ctx context.Context, clientID uuid.UUID, url string) (*ClientRedirectUrl, error)
	GetRedirectURLs(ctx context.Context, clientID uuid.UUID) ([]string, error)

	// OIDC Consent
	CountUserAuthorizations(ctx context.Context, userID uuid.UUID, clientID uuid.UUID, scopes []string) (int64, error)
	FindScopeByName(ctx context.Context, name string) (*Scope, error)
	CreateUserAuthorization(ctx context.Context, auth *UserAuthorization) error

	// Auth Code
	CreateAuthorizationCode(ctx context.Context, code *AuthorizationCode) error
	FindAuthorizationCode(ctx context.Context, code string) (*AuthorizationCode, error)
	DeleteAuthorizationCode(ctx context.Context, code string) error

	// Refresh Sessions
	CreateRefreshToken(ctx context.Context, token *RefreshToken, history *LoginHistory) error
	FindRefreshTokenByHash(ctx context.Context, hash string) (*RefreshToken, error)
	UpdateRefreshToken(ctx context.Context, token *RefreshToken) error
	GetUserSessions(ctx context.Context, userID uuid.UUID) ([]RefreshToken, error)
	RevokeAllOtherSessions(ctx context.Context, userID uuid.UUID, currentSessionID *uuid.UUID) error

	// MFA Backup Codes
	SaveBackupCodes(ctx context.Context, userID uuid.UUID, codes []MfaBackupCode) error
	GetUnusedBackupCodes(ctx context.Context, userID uuid.UUID) ([]MfaBackupCode, error)
	MarkBackupCodeUsed(ctx context.Context, codeID int) error

	// Notifications
	GetNotifications(ctx context.Context, userID uuid.UUID) ([]Notification, error)
	CreateNotification(ctx context.Context, notification *Notification) error
	MarkAllNotificationsRead(ctx context.Context, userID uuid.UUID) error

	// Audit Logs
	CreateAuditEvent(ctx context.Context, event *AuditEvent) error
	GetAuditLogs(ctx context.Context, page, limit int, action, search string) ([]AuditEvent, int64, error)
}

type Service interface {
	// Authentication & Registration
	RegisterUser(ctx context.Context, email, password string) (*User, error)
	AuthenticateUser(ctx context.Context, email, password string) (*User, error)
	SendVerificationOTP(ctx context.Context, email string) (string, error)
	VerifyOTP(ctx context.Context, email string, otp string) (bool, error)
	VerifyCaptcha(ctx context.Context, token string, expectedAction string) (bool, error)
	
	// Failed Login lockouts
	GetFailedLoginAttempts(ctx context.Context, email string) (int64, error)
	GetLockoutTTL(ctx context.Context, email string) (time.Duration, error)
	IncrementFailedLoginAttempts(ctx context.Context, email string) (int64, error)
	ResetFailedLoginAttempts(ctx context.Context, email string) error

	// Password Recovery
	SendPasswordResetOTP(ctx context.Context, email string) (string, error)
	ResetPassword(ctx context.Context, email, otp, newPassword string) error

	// Email & Password Management Flows (3-step)
	InitiateEmailChangeStep1(ctx context.Context, userIDStr string) (string, error)
	VerifyEmailChangeStep1(ctx context.Context, userIDStr, otp string) (string, error)
	CheckNewEmailStep2(ctx context.Context, userIDStr, tempToken, newEmail string) (string, error)
	ConfirmEmailChangeStep3(ctx context.Context, userIDStr, tempToken, otp string) error

	ChangePasswordStep1Verify(ctx context.Context, userIDStr, oldPassword string) (bool, string, error)
	ChangePasswordStep2VerifyMFA(ctx context.Context, userIDStr, tempToken, code string) error
	ChangePasswordStep3Update(ctx context.Context, userIDStr, tempToken, newPassword string) error

	// User Profiles
	GetUserProfile(ctx context.Context, userIDStr string) (*Profile, error)
	UpdateUserProfile(ctx context.Context, userIDStr, fullName, avatarURL, bio string) (*Profile, error)

	// MFA
	GenerateMfaSetup(ctx context.Context, userIDStr, email string) (string, string, error)
	EnableMfa(ctx context.Context, userIDStr, code string) (bool, error)
	DisableMfa(ctx context.Context, userIDStr, code string) (bool, error)
	VerifyMfaCode(ctx context.Context, userIDStr, code string) (bool, error)
	VerifyBackupCode(ctx context.Context, userID uuid.UUID, rawCode string) (bool, error)
	GenerateBackupCodes(ctx context.Context, userID uuid.UUID) ([]string, error)
	GenerateMfaToken(ctx context.Context, user *User) (string, error)

	// Token Rotation & Refresh Sessions
	CreateRefreshToken(ctx context.Context, userID uuid.UUID, clientID *uuid.UUID, ipAddress, userAgent string) (string, string, error)
	RefreshAccessToken(ctx context.Context, rawRefreshToken, ipAddress, userAgent string) (string, string, error)
	GetUserSessions(ctx context.Context, userID uuid.UUID) ([]RefreshToken, error)
	RevokeSession(ctx context.Context, userID uuid.UUID, sessionID uuid.UUID) error
	RevokeAllOtherSessions(ctx context.Context, userID uuid.UUID, currentSessionID *uuid.UUID) error
	GenerateToken(ctx context.Context, user *User, scope string, sessionID string) (string, error)
	GenerateTokenWithDuration(ctx context.Context, user *User, scope string, sessionID string, duration time.Duration) (string, error)
	GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error)

	// Clients Management
	GetClients(ctx context.Context, ownerID string) ([]ClientDTO, error)
	CreateClient(ctx context.Context, name, appClientID string, isPkceRequired bool, redirectURLs []string, ownerID *uuid.UUID) (*Client, string, error)
	UpdateClient(ctx context.Context, id, name string, isPkceRequired bool, redirectURLs []string) error
	DeleteClient(ctx context.Context, id string) error
	ValidateClient(ctx context.Context, clientID, redirectURI string) (*Client, error)
	GetClientByAppID(ctx context.Context, clientID string) (*Client, error)
	IsClientOwner(ctx context.Context, clientID, userID string) (bool, error)
	RegenerateClientSecret(ctx context.Context, clientID, ownerID string, isAdmin bool) (string, error)

	// OIDC Flow Helpers
	CreateAuthorizationCode(ctx context.Context, userID, clientID uuid.UUID, challenge, method, scope string) (string, error)
	ExchangeCode(ctx context.Context, clientID, clientSecret, code, verifier, redirectURI string) (*User, *Client, string, error)
	SubmitConsent(ctx context.Context, userID uuid.UUID, clientID string, scopes []string) error

	// Admin Governance
	GetUsers(ctx context.Context) ([]AdminUserDTO, error)
	UpdateUserRole(ctx context.Context, userID string, roleName string, assign bool) error
	UpdateUserStatus(ctx context.Context, userID string, status string) error
	DeleteUser(ctx context.Context, userID string) error
	UnlockUser(ctx context.Context, userID string) error
	GetAuditLogs(ctx context.Context, page, limit int, action, search string) (*AuditLogsResponse, error)

	// Security Auditor
	LogSecurityEvent(ctx context.Context, actorID, action, email, ip, userAgent, details string)
}
