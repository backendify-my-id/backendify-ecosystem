package repository

import (
	"context"
	"errors"
	"time"

	"backendify-ecosystem/services/identity-provider/internal/auth"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type pgRepository struct {
	db *gorm.DB
}

func NewPostgresRepository(db *gorm.DB) auth.Repository {
	return &pgRepository{db: db}
}

// User Implementations

func (r *pgRepository) FindUserByEmail(ctx context.Context, email string) (*auth.User, error) {
	var user auth.User
	err := r.db.WithContext(ctx).Where("email = ?", email).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *pgRepository) FindUserByID(ctx context.Context, id uuid.UUID) (*auth.User, error) {
	var user auth.User
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *pgRepository) CreateUser(ctx context.Context, user *auth.User, defaultRole string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(user).Error; err != nil {
			return err
		}

		var role auth.Role
		if err := tx.Where("role_name = ?", defaultRole).First(&role).Error; err != nil {
			return errors.New("default role not found in database")
		}

		userRole := auth.UserRole{
			UserID: user.ID,
			RoleID: role.ID,
		}
		return tx.Create(&userRole).Error
	})
}

func (r *pgRepository) UpdateUser(ctx context.Context, user *auth.User) error {
	return r.db.WithContext(ctx).Save(user).Error
}

func (r *pgRepository) DeleteUser(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", id).Delete(&auth.RefreshToken{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", id).Delete(&auth.AuthorizationCode{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", id).Delete(&auth.UserAuthorization{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", id).Delete(&auth.UserRole{}).Error; err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", id).Delete(&auth.Profile{}).Error; err != nil {
			return err
		}
		result := tx.Where("id = ?", id).Delete(&auth.User{})
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return errors.New("user not found")
		}
		return nil
	})
}

func (r *pgRepository) GetUsers(ctx context.Context) ([]auth.User, error) {
	var users []auth.User
	err := r.db.WithContext(ctx).Preload("Profile").Order("created_at desc").Find(&users).Error
	return users, err
}

// Roles Implementations

func (r *pgRepository) GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error) {
	var roleNames []string
	err := r.db.WithContext(ctx).
		Table("roles").
		Select("roles.role_name").
		Joins("INNER JOIN user_roles ON user_roles.role_id = roles.id").
		Where("user_roles.user_id = ?", userID).
		Pluck("role_name", &roleNames).Error
	if err != nil {
		return nil, err
	}
	if roleNames == nil {
		return []string{}, nil
	}
	return roleNames, nil
}

func (r *pgRepository) FindRoleByName(ctx context.Context, name string) (*auth.Role, error) {
	var role auth.Role
	err := r.db.WithContext(ctx).Where("role_name = ?", name).First(&role).Error
	if err != nil {
		return nil, err
	}
	return &role, nil
}

func (r *pgRepository) UpdateUserRole(ctx context.Context, userID uuid.UUID, roleID int, assign bool, removeAdmin bool, adminRoleID int) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if assign {
			if removeAdmin {
				if err := tx.Where("user_id = ? AND role_id = ?", userID, adminRoleID).Delete(&auth.UserRole{}).Error; err != nil {
					return err
				}
			} else if roleID == adminRoleID {
				// If assigning admin, remove all other roles for safety
				if err := tx.Where("user_id = ?", userID).Delete(&auth.UserRole{}).Error; err != nil {
					return err
				}
			}

			// Ensure the role is assigned
			var count int64
			tx.Model(&auth.UserRole{}).Where("user_id = ? AND role_id = ?", userID, roleID).Count(&count)
			if count == 0 {
				userRole := auth.UserRole{
					UserID: userID,
					RoleID: roleID,
				}
				if err := tx.Create(&userRole).Error; err != nil {
					return err
				}
			}
		} else {
			// Unassign role
			if err := tx.Where("user_id = ? AND role_id = ?", userID, roleID).Delete(&auth.UserRole{}).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// Profile Implementations

func (r *pgRepository) GetUserProfile(ctx context.Context, userID uuid.UUID) (*auth.Profile, error) {
	var profile auth.Profile
	err := r.db.WithContext(ctx).Where("user_id = ?", userID).First(&profile).Error
	if err != nil {
		return nil, err
	}
	return &profile, nil
}

func (r *pgRepository) UpdateUserProfile(ctx context.Context, profile *auth.Profile) error {
	return r.db.WithContext(ctx).Save(profile).Error
}

// Client Implementations

func (r *pgRepository) FindClientByID(ctx context.Context, id uuid.UUID) (*auth.Client, error) {
	var client auth.Client
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&client).Error
	if err != nil {
		return nil, err
	}
	return &client, nil
}

func (r *pgRepository) FindClientByAppID(ctx context.Context, clientID string) (*auth.Client, error) {
	var client auth.Client
	err := r.db.WithContext(ctx).Where("client_id = ?", clientID).First(&client).Error
	if err != nil {
		return nil, err
	}
	return &client, nil
}

func (r *pgRepository) GetClients(ctx context.Context, ownerID string) ([]auth.Client, error) {
	var clients []auth.Client
	query := r.db.WithContext(ctx).Order("created_at desc")
	if ownerID != "" {
		query = query.Where("user_id = ?", ownerID)
	}
	err := query.Find(&clients).Error
	return clients, err
}

func (r *pgRepository) CreateClient(ctx context.Context, client *auth.Client, redirectUrls []string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(client).Error; err != nil {
			return err
		}
		for _, u := range redirectUrls {
			if u == "" {
				continue
			}
			ru := auth.ClientRedirectUrl{
				ClientID: client.ID,
				Url:      u,
			}
			if err := tx.Create(&ru).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *pgRepository) UpdateClient(ctx context.Context, client *auth.Client, redirectUrls []string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(client).Error; err != nil {
			return err
		}
		if redirectUrls != nil {
			if err := tx.Where("client_id = ?", client.ID).Delete(&auth.ClientRedirectUrl{}).Error; err != nil {
				return err
			}
			for _, u := range redirectUrls {
				if u == "" {
					continue
				}
				ru := auth.ClientRedirectUrl{
					ClientID: client.ID,
					Url:      u,
				}
				if err := tx.Create(&ru).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
}

func (r *pgRepository) DeleteClient(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("client_id = ?", id).Delete(&auth.ClientRedirectUrl{}).Error; err != nil {
			return err
		}
		if err := tx.Where("client_id = ?", id).Delete(&auth.RefreshToken{}).Error; err != nil {
			return err
		}
		result := tx.Delete(&auth.Client{}, "id = ?", id)
		if result.Error != nil {
			return result.Error
		}
		if result.RowsAffected == 0 {
			return errors.New("client not found")
		}
		return nil
	})
}

func (r *pgRepository) FindRedirectURL(ctx context.Context, clientID uuid.UUID, url string) (*auth.ClientRedirectUrl, error) {
	var ru auth.ClientRedirectUrl
	err := r.db.WithContext(ctx).Where("client_id = ? AND url = ?", clientID, url).First(&ru).Error
	if err != nil {
		return nil, err
	}
	return &ru, nil
}

func (r *pgRepository) GetRedirectURLs(ctx context.Context, clientID uuid.UUID) ([]string, error) {
	var urls []string
	err := r.db.WithContext(ctx).Model(&auth.ClientRedirectUrl{}).Where("client_id = ?", clientID).Pluck("url", &urls).Error
	return urls, err
}

// OIDC Consent Implementations

func (r *pgRepository) CountUserAuthorizations(ctx context.Context, userID uuid.UUID, clientID uuid.UUID, scopes []string) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).Model(&auth.UserAuthorization{}).
		Joins("JOIN scopes ON scopes.id = user_authorizations.scope_id").
		Where("user_authorizations.user_id = ? AND user_authorizations.client_id = ? AND scopes.scope_name IN ?", userID, clientID, scopes).
		Count(&count).Error
	return count, err
}

func (r *pgRepository) FindScopeByName(ctx context.Context, name string) (*auth.Scope, error) {
	var scope auth.Scope
	err := r.db.WithContext(ctx).Where("scope_name = ?", name).First(&scope).Error
	if err != nil {
		return nil, err
	}
	return &scope, nil
}

func (r *pgRepository) CreateUserAuthorization(ctx context.Context, userAuth *auth.UserAuthorization) error {
	return r.db.WithContext(ctx).Create(userAuth).Error
}

// Auth Code Implementations

func (r *pgRepository) CreateAuthorizationCode(ctx context.Context, code *auth.AuthorizationCode) error {
	return r.db.WithContext(ctx).Create(code).Error
}

func (r *pgRepository) FindAuthorizationCode(ctx context.Context, code string) (*auth.AuthorizationCode, error) {
	var authCode auth.AuthorizationCode
	err := r.db.WithContext(ctx).Preload("User").Preload("Client").Where("code = ?", code).First(&authCode).Error
	if err != nil {
		return nil, err
	}
	return &authCode, nil
}

func (r *pgRepository) DeleteAuthorizationCode(ctx context.Context, code string) error {
	return r.db.WithContext(ctx).Where("code = ?", code).Delete(&auth.AuthorizationCode{}).Error
}

// Refresh Sessions Implementations

func (r *pgRepository) CreateRefreshToken(ctx context.Context, token *auth.RefreshToken, history *auth.LoginHistory) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(token).Error; err != nil {
			return err
		}
		if history != nil {
			if err := tx.Create(history).Error; err != nil {
				return err
			}
		}
		// Update LastLoginAt
		now := time.Now()
		return tx.Model(&auth.User{}).Where("id = ?", token.UserID).Update("last_login_at", &now).Error
	})
}

func (r *pgRepository) FindRefreshTokenByHash(ctx context.Context, hash string) (*auth.RefreshToken, error) {
	var token auth.RefreshToken
	err := r.db.WithContext(ctx).Preload("User").Where("token_hash = ?", hash).First(&token).Error
	if err != nil {
		return nil, err
	}
	return &token, nil
}

func (r *pgRepository) UpdateRefreshToken(ctx context.Context, token *auth.RefreshToken) error {
	return r.db.WithContext(ctx).Save(token).Error
}

func (r *pgRepository) GetUserSessions(ctx context.Context, userID uuid.UUID) ([]auth.RefreshToken, error) {
	var sessions []auth.RefreshToken
	err := r.db.WithContext(ctx).Preload("Client").Where("user_id = ? AND revoked = ?", userID, false).Order("created_at desc").Find(&sessions).Error
	return sessions, err
}

func (r *pgRepository) RevokeAllOtherSessions(ctx context.Context, userID uuid.UUID, currentSessionID *uuid.UUID) error {
	query := r.db.WithContext(ctx).Model(&auth.RefreshToken{}).Where("user_id = ? AND revoked = ?", userID, false)
	if currentSessionID != nil {
		query = query.Where("id != ?", *currentSessionID)
	}
	return query.Update("revoked", true).Error
}

// MFA Backup Codes Implementations

func (r *pgRepository) SaveBackupCodes(ctx context.Context, userID uuid.UUID, codes []auth.MfaBackupCode) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_id = ?", userID).Delete(&auth.MfaBackupCode{}).Error; err != nil {
			return err
		}
		for _, c := range codes {
			if err := tx.Create(&c).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *pgRepository) GetUnusedBackupCodes(ctx context.Context, userID uuid.UUID) ([]auth.MfaBackupCode, error) {
	var codes []auth.MfaBackupCode
	// SELECT FOR UPDATE for concurrency protection
	err := r.db.WithContext(ctx).Clauses(clause.Locking{Strength: "UPDATE"}).Where("user_id = ? AND used = ?", userID, false).Find(&codes).Error
	return codes, err
}

func (r *pgRepository) MarkBackupCodeUsed(ctx context.Context, codeID int) error {
	return r.db.WithContext(ctx).Model(&auth.MfaBackupCode{}).Where("id = ?", codeID).Update("used", true).Error
}

// Notifications Implementations

func (r *pgRepository) GetNotifications(ctx context.Context, userID uuid.UUID) ([]auth.Notification, error) {
	var notifications []auth.Notification
	err := r.db.WithContext(ctx).Where("user_id = ?", userID).Order("created_at DESC").Limit(25).Find(&notifications).Error
	return notifications, err
}

func (r *pgRepository) CreateNotification(ctx context.Context, n *auth.Notification) error {
	return r.db.WithContext(ctx).Create(n).Error
}

func (r *pgRepository) MarkAllNotificationsRead(ctx context.Context, userID uuid.UUID) error {
	return r.db.WithContext(ctx).Model(&auth.Notification{}).Where("user_id = ? AND unread = ?", userID, true).Update("unread", false).Error
}

// Audit Logs Implementations

func (r *pgRepository) CreateAuditEvent(ctx context.Context, event *auth.AuditEvent) error {
	return r.db.WithContext(ctx).Create(event).Error
}

func (r *pgRepository) GetAuditLogs(ctx context.Context, page, limit int, action, search string) ([]auth.AuditEvent, int64, error) {
	var logs []auth.AuditEvent
	var total int64

	db := r.db.WithContext(ctx).Model(&auth.AuditEvent{})

	if action != "" {
		db = db.Where("action = ?", action)
	}

	if search != "" {
		searchLike := "%" + search + "%"
		db = db.Where("actor_id LIKE ? OR details LIKE ? OR ip_address LIKE ? OR email_hash LIKE ? OR action LIKE ?", searchLike, searchLike, searchLike, searchLike, searchLike)
	}

	if err := db.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	offset := (page - 1) * limit
	err := db.Order("timestamp desc").Offset(offset).Limit(limit).Find(&logs).Error
	return logs, total, err
}
