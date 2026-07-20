package service

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"backendify-ecosystem/services/identity-provider/internal/auth"
	"backendify-ecosystem/services/identity-provider/internal/platform/mailer"
	"backendify-ecosystem/services/identity-provider/internal/platform/otp"
	"backendify-ecosystem/services/identity-provider/internal/platform/validator"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/pquerna/otp/totp"
	"golang.org/x/crypto/bcrypt"
	"github.com/redis/go-redis/v9"
)

type authService struct {
	repo  auth.Repository
	rdb   *redis.Client
}

func NewAuthService(repo auth.Repository, rdb *redis.Client) auth.Service {
	return &authService{
		repo:  repo,
		rdb:   rdb,
	}
}

// Authentication & Registration

func (s *authService) RegisterUser(ctx context.Context, email, password string) (*auth.User, error) {
	// Check if already registered
	_, err := s.repo.FindUserByEmail(ctx, email)
	if err == nil {
		return nil, errors.New("email already registered")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	user := &auth.User{
		Email:        email,
		PasswordHash: string(hashedPassword),
		Profile: auth.Profile{
			FullName:  "",
			AvatarUrl: "",
			Bio:       "",
		},
	}

	if err := s.repo.CreateUser(ctx, user, "user"); err != nil {
		return nil, err
	}

	return user, nil
}

func (s *authService) AuthenticateUser(ctx context.Context, email, password string) (*auth.User, error) {
	user, err := s.repo.FindUserByEmail(ctx, email)
	if err != nil {
		return nil, errors.New("invalid email or password")
	}

	if user.Status != "active" {
		if user.Status == "suspended" {
			return nil, errors.New("your account is temporarily suspended. please contact support")
		} else if user.Status == "banned" {
			return nil, errors.New("your account has been permanently banned. access denied")
		}
		return nil, fmt.Errorf("account status is '%s'. please contact support", user.Status)
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(password))
	if err != nil {
		return nil, errors.New("invalid email or password")
	}

	return user, nil
}

func (s *authService) SendVerificationOTP(ctx context.Context, email string) (string, error) {
	code, err := otp.GenerateOTP(6)
	if err != nil {
		return "", err
	}

	err = s.rdb.Set(ctx, "otp:"+email, code, 5*time.Minute).Err()
	if err != nil {
		return "", err
	}

	log.Printf("[DEV] Verification OTP for %s: %s", email, code)

	go func() {
		subject := "Verify Your Backendify IdP Account"
		title := "Verifikasi Akun"
		subtitle := "Aktivasi Identitas Pengguna"
		body := "Terima kasih telah mendaftar di Backendify Identity Provider. Silakan verifikasi alamat email Anda dengan menggunakan kode OTP 6-digit di bawah ini."
		warning := "Jika Anda tidak mendaftarkan akun di Backendify, silakan abaikan email ini secara aman."
		_ = mailer.SendHTMLTemplateEmail(email, subject, title, subtitle, body, code, "5 Menit", warning)
	}()

	return code, nil
}

func (s *authService) VerifyOTP(ctx context.Context, email string, code string) (bool, error) {
	storedOTP, err := s.rdb.Get(ctx, "otp:"+email).Result()
	if err != nil {
		return false, errors.New("OTP expired or invalid")
	}

	if storedOTP != code {
		return false, errors.New("incorrect OTP code")
	}

	user, err := s.repo.FindUserByEmail(ctx, email)
	if err != nil {
		return false, err
	}

	user.IsEmailVerified = true
	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return false, err
	}

	s.rdb.Del(ctx, "otp:"+email)

	return true, nil
}

func (s *authService) VerifyCaptcha(ctx context.Context, token string, expectedAction string) (bool, error) {
	secretKey := os.Getenv("TURNSTILE_SECRET_KEY")
	if secretKey == "" {
		return true, nil // Disabled in dev
	}

	apiURL := "https://challenges.cloudflare.com/turnstile/v0/siteverify"
	resp, err := http.PostForm(apiURL, url.Values{
		"secret":   {secretKey},
		"response": {token},
	})
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	var result struct {
		Success  bool     `json:"success"`
		Hostname string   `json:"hostname"`
		Action   string   `json:"action"`
		Errors   []string `json:"error-codes"`
	}

	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return false, err
	}

	if result.Success {
		allowedHostname := os.Getenv("APP_HOSTNAME")
		if allowedHostname != "" && result.Hostname != allowedHostname {
			log.Printf("[SECURITY WARNING] Turnstile Hostname mismatch: expected %s, got %s", allowedHostname, result.Hostname)
			return false, errors.New("hostname mismatch")
		}

		if expectedAction != "" && result.Action != "" && result.Action != expectedAction {
			log.Printf("[SECURITY WARNING] Turnstile Action mismatch: expected %s, got %s", expectedAction, result.Action)
			return false, errors.New("action mismatch")
		}
	}

	return result.Success, nil
}

// Lockout Tracking

func (s *authService) GetFailedLoginAttempts(ctx context.Context, email string) (int64, error) {
	val, err := s.rdb.Get(ctx, "failed_logins:"+email).Int64()
	if err != nil {
		if err == redis.Nil {
			return 0, nil
		}
		return 0, err
	}
	return val, nil
}

func (s *authService) GetLockoutTTL(ctx context.Context, email string) (time.Duration, error) {
	ttl, err := s.rdb.TTL(ctx, "failed_logins:"+email).Result()
	if err != nil {
		return 0, err
	}
	return ttl, nil
}

func (s *authService) IncrementFailedLoginAttempts(ctx context.Context, email string) (int64, error) {
	key := "failed_logins:" + email
	val, err := s.rdb.Incr(ctx, key).Result()
	if err != nil {
		return 0, err
	}
	if val == 1 {
		s.rdb.Expire(ctx, key, 15*time.Minute)
	}
	return val, nil
}

func (s *authService) ResetFailedLoginAttempts(ctx context.Context, email string) error {
	return s.rdb.Del(ctx, "failed_logins:"+email).Err()
}

// Password Recovery

func (s *authService) SendPasswordResetOTP(ctx context.Context, email string) (string, error) {
	code, err := otp.GenerateOTP(6)
	if err != nil {
		return "", err
	}

	err = s.rdb.Set(ctx, "pwd_reset:"+email, code, 15*time.Minute).Err()
	if err != nil {
		return "", err
	}

	log.Printf("[DEV] Password reset OTP for %s: %s", email, code)

	go func() {
		subject := "Backendify IdP - Password Reset Code"
		title := "Atur Ulang Kata Sandi"
		subtitle := "Keamanan Kredensial Pengguna"
		body := "Kami menerima permintaan untuk mengatur ulang kata sandi akun Anda. Gunakan kode verifikasi di bawah ini untuk melanjutkan pemulihan kata sandi."
		warning := "Jika Anda tidak meminta pengaturan ulang kata sandi ini, harap abaikan email ini secara aman."
		_ = mailer.SendHTMLTemplateEmail(email, subject, title, subtitle, body, code, "15 Menit", warning)
	}()

	return code, nil
}

func (s *authService) ResetPassword(ctx context.Context, email, code, newPassword string) error {
	storedOTP, err := s.rdb.Get(ctx, "pwd_reset:"+email).Result()
	if err != nil {
		return errors.New("reset code has expired or is invalid")
	}

	if storedOTP != code {
		return errors.New("incorrect reset code")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	user, err := s.repo.FindUserByEmail(ctx, email)
	if err != nil {
		return errors.New("user not found")
	}

	user.PasswordHash = string(hashedPassword)
	user.IsEmailVerified = true // Reset password verifies email implicitly
	
	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return err
	}

	s.rdb.Del(ctx, "pwd_reset:"+email)

	return nil
}

// High Security 3-Step Email Change

func (s *authService) InitiateEmailChangeStep1(ctx context.Context, userIDStr string) (string, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return "", errors.New("invalid user ID")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return "", errors.New("user not found")
	}

	code, err := otp.GenerateOTP(6)
	if err != nil {
		return "", err
	}

	err = s.rdb.Set(ctx, "email_change:otp:old:"+userIDStr, code, 5*time.Minute).Err()
	if err != nil {
		return "", errors.New("failed to save OTP in cache")
	}

	// Dispatch OTP
	subject := "Change Email Request - Verification OTP"
	title := "Verifikasi Perubahan Email"
	subtitle := "Langkah 1: Verifikasi Identitas Email Lama"
	bodyText := "Anda telah meminta untuk mengubah alamat email terdaftar pada akun Anda. Silakan verifikasi identitas email lama Anda menggunakan kode OTP di bawah ini."
	warning := "Jika Anda tidak meminta perubahan email ini, harap segera amankan akun Anda."

	go func() {
		_ = mailer.SendHTMLTemplateEmail(user.Email, subject, title, subtitle, bodyText, code, "5 Menit", warning)
	}()

	log.Printf("[DEV] Step 1 OTP for User %s to old email (%s): %s", userIDStr, user.Email, code)

	return code, nil
}

func (s *authService) VerifyEmailChangeStep1(ctx context.Context, userIDStr, code string) (string, error) {
	redisKey := "email_change:otp:old:" + userIDStr

	script := `
		local val = redis.call('get', KEYS[1])
		if val then
			redis.call('del', KEYS[1])
		end
		return val
	`
	res, err := s.rdb.Eval(ctx, script, []string{redisKey}).Result()
	if err != nil {
		if err == redis.Nil {
			return "", errors.New("OTP expired or not requested")
		}
		return "", err
	}

	cachedOtp, ok := res.(string)
	if !ok || cachedOtp == "" {
		return "", errors.New("OTP expired or not requested")
	}

	if cachedOtp != code {
		return "", errors.New("invalid OTP code")
	}

	bytes := make([]byte, 24)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	tempToken := hex.EncodeToString(bytes)

	err = s.rdb.Set(ctx, "email_change:session:"+userIDStr, tempToken, 10*time.Minute).Err()
	if err != nil {
		return "", errors.New("failed to create temporary session in cache")
	}

	return tempToken, nil
}

func (s *authService) CheckNewEmailStep2(ctx context.Context, userIDStr, tempToken, newEmail string) (string, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return "", errors.New("invalid user ID")
	}

	cachedToken, err := s.rdb.Get(ctx, "email_change:session:"+userIDStr).Result()
	if err != nil || cachedToken != tempToken {
		return "", errors.New("invalid or expired verification session")
	}

	// Check if new email is registered to another user
	otherUser, err := s.repo.FindUserByEmail(ctx, newEmail)
	if err == nil && otherUser.ID != userID {
		return "", errors.New("email address is already registered")
	}

	code, err := otp.GenerateOTP(6)
	if err != nil {
		return "", err
	}

	payload := map[string]string{
		"new_email":  newEmail,
		"otp":        code,
		"temp_token": tempToken,
	}
	payloadJSON, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	err = s.rdb.Set(ctx, "email_change:step3:"+userIDStr, payloadJSON, 5*time.Minute).Err()
	if err != nil {
		return "", errors.New("failed to store step 3 state in cache")
	}

	subject := "Verify Your New Email Address - Verification OTP"
	title := "Konfirmasi Email Baru"
	subtitle := "Langkah 3: Konfirmasi Kepemilikan Email Baru"
	bodyText := "Langkah terakhir untuk memperbarui email Anda. Silakan verifikasi kepemilikan alamat email baru ini dengan menggunakan kode OTP di bawah ini."
	warning := "Jika Anda tidak mengajukan perubahan email ini, abaikan email ini secara aman."

	go func() {
		_ = mailer.SendHTMLTemplateEmail(newEmail, subject, title, subtitle, bodyText, code, "5 Menit", warning)
	}()

	log.Printf("[DEV] Step 3 OTP for User %s to new email (%s): %s", userIDStr, newEmail, code)

	return code, nil
}

func (s *authService) ConfirmEmailChangeStep3(ctx context.Context, userIDStr, tempToken, code string) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid user ID")
	}

	step3Key := "email_change:step3:" + userIDStr

	script := `
		local val = redis.call('get', KEYS[1])
		if val then
			redis.call('del', KEYS[1])
		end
		return val
	`
	res, err := s.rdb.Eval(ctx, script, []string{step3Key}).Result()
	if err != nil {
		if err == redis.Nil {
			return errors.New("verification session expired or not initiated")
		}
		return err
	}

	payloadStr, ok := res.(string)
	if !ok || payloadStr == "" {
		return errors.New("verification session expired or not initiated")
	}

	var payload map[string]string
	if err := json.Unmarshal([]byte(payloadStr), &payload); err != nil {
		return err
	}

	if payload["temp_token"] != tempToken {
		return errors.New("invalid verification session")
	}
	if payload["otp"] != code {
		return errors.New("invalid OTP code for the new email")
	}

	newEmail := payload["new_email"]

	// DB check duplication again
	otherUser, err := s.repo.FindUserByEmail(ctx, newEmail)
	if err == nil && otherUser.ID != userID {
		return errors.New("email address is already registered to another user")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return errors.New("user not found")
	}

	user.Email = newEmail
	user.IsEmailVerified = true

	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return err
	}

	s.rdb.Del(ctx, "email_change:session:"+userIDStr)
	s.rdb.Del(ctx, "user:cache:"+userIDStr)

	return nil
}

// 3-Step Password Change Flow

func (s *authService) ChangePasswordStep1Verify(ctx context.Context, userIDStr, oldPassword string) (bool, string, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return false, "", errors.New("invalid request or verification failed")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return false, "", errors.New("invalid request or verification failed")
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(oldPassword))
	if err != nil {
		return false, "", errors.New("invalid request or verification failed")
	}

	bytes := make([]byte, 24)
	if _, err := rand.Read(bytes); err != nil {
		return false, "", err
	}
	tempToken := hex.EncodeToString(bytes)

	step := "authenticated"
	if !user.MfaEnabled {
		step = "mfa_verified"
	}

	payload := map[string]string{
		"step":       step,
		"temp_token": tempToken,
	}
	payloadJSON, err := json.Marshal(payload)
	if err != nil {
		return false, "", err
	}

	err = s.rdb.Set(ctx, "password_change:session:"+userIDStr, payloadJSON, 10*time.Minute).Err()
	if err != nil {
		return false, "", errors.New("failed to save password change session in cache")
	}

	return user.MfaEnabled, tempToken, nil
}

func (s *authService) ChangePasswordStep2VerifyMFA(ctx context.Context, userIDStr, tempToken, code string) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid request or verification failed")
	}

	sessionKey := "password_change:session:" + userIDStr
	payloadStr, err := s.rdb.Get(ctx, sessionKey).Result()
	if err != nil {
		return errors.New("verification session expired or not initiated")
	}

	var payload map[string]string
	if err := json.Unmarshal([]byte(payloadStr), &payload); err != nil {
		return err
	}

	if payload["temp_token"] != tempToken || payload["step"] != "authenticated" {
		return errors.New("invalid or expired verification session")
	}

	totpValid, _ := s.VerifyMfaCode(ctx, userIDStr, code)
	if !totpValid {
		backupValid, errBackup := s.VerifyBackupCode(ctx, userID, code)
		if errBackup != nil || !backupValid {
			return errors.New("invalid verification code")
		}
	}

	payload["step"] = "mfa_verified"
	payloadJSON, err := json.Marshal(payload)
	if err != nil {
		return err
	}

	return s.rdb.Set(ctx, sessionKey, payloadJSON, 10*time.Minute).Err()
}

func (s *authService) ChangePasswordStep3Update(ctx context.Context, userIDStr, tempToken, newPassword string) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid request or verification failed")
	}

	sessionKey := "password_change:session:" + userIDStr
	payloadStr, err := s.rdb.Get(ctx, sessionKey).Result()
	if err != nil {
		return errors.New("verification session expired or not initiated")
	}

	var payload map[string]string
	if err := json.Unmarshal([]byte(payloadStr), &payload); err != nil {
		return err
	}

	if payload["temp_token"] != tempToken || payload["step"] != "mfa_verified" {
		return errors.New("invalid or expired verification session")
	}

	if len(newPassword) < 8 {
		return errors.New("password must be at least 8 characters long")
	}
	if !validator.IsValidPassword(newPassword) {
		return errors.New("password must contain uppercase, lowercase, numbers, and symbols")
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return errors.New("user not found")
	}

	user.PasswordHash = string(hashedPassword)
	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return err
	}

	// Purge sessions & audit codes
	sessions, err := s.repo.GetUserSessions(ctx, userID)
	_ = s.repo.RevokeAllOtherSessions(ctx, userID, nil)

	// Blacklist all active session IDs in Redis
	for _, sess := range sessions {
		s.rdb.Set(ctx, "session:revoked:"+sess.ID.String(), "1", 24*time.Hour)
	}

	s.rdb.Del(ctx, "user:cache:"+userIDStr)
	s.rdb.Del(ctx, sessionKey)

	subject := "Security Notification: Password Changed"
	title := "Kata Sandi Diperbarui"
	subtitle := "Notifikasi Keamanan Akun"
	bodyText := "Kata sandi untuk akun Backendify Anda telah berhasil diubah secara aman. Semua sesi login aktif lainnya di perangkat lain telah dinonaktifkan demi keselamatan Anda."
	warning := "Jika Anda tidak melakukan perubahan ini, silakan hubungi tim administrator atau dukungan kami segera."

	go func() {
		_ = mailer.SendHTMLTemplateEmail(user.Email, subject, title, subtitle, bodyText, "", "", warning)
	}()

	return nil
}

// User Profiles

func (s *authService) GetUserProfile(ctx context.Context, userIDStr string) (*auth.Profile, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return nil, errors.New("invalid user ID")
	}

	profile, err := s.repo.GetUserProfile(ctx, userID)
	if err != nil {
		// Create default profile
		profile = &auth.Profile{
			UserID:    userID,
			FullName:  "",
			AvatarUrl: "",
			Bio:       "",
		}
		_ = s.repo.UpdateUserProfile(ctx, profile)
	}

	return profile, nil
}

func (s *authService) UpdateUserProfile(ctx context.Context, userIDStr, fullName, avatarURL, bio string) (*auth.Profile, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return nil, errors.New("invalid user ID")
	}

	profile, err := s.repo.GetUserProfile(ctx, userID)
	if err != nil {
		profile = &auth.Profile{
			UserID: userID,
		}
	}

	profile.FullName = fullName
	profile.AvatarUrl = avatarURL
	profile.Bio = bio

	if err := s.repo.UpdateUserProfile(ctx, profile); err != nil {
		return nil, err
	}

	return profile, nil
}

// MFA Operations

func (s *authService) GenerateMfaSetup(ctx context.Context, userIDStr, email string) (string, string, error) {
	key, err := totp.Generate(totp.GenerateOpts{
		Issuer:      "Backendify",
		AccountName: email,
	})
	if err != nil {
		return "", "", err
	}

	err = s.rdb.Set(ctx, "mfa_setup:"+userIDStr, key.Secret(), 15*time.Minute).Err()
	if err != nil {
		return "", "", errors.New("failed to initiate MFA setup in cache")
	}

	return key.Secret(), key.URL(), nil
}

func (s *authService) EnableMfa(ctx context.Context, userIDStr, code string) (bool, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return false, errors.New("invalid user ID")
	}

	tempSecret, err := s.rdb.Get(ctx, "mfa_setup:"+userIDStr).Result()
	if err != nil {
		return false, errors.New("MFA setup session has expired. Please initiate setup again")
	}

	valid := totp.Validate(code, tempSecret)
	if !valid {
		return false, errors.New("invalid verification code")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return false, errors.New("user not found")
	}

	user.MfaEnabled = true
	user.MfaSecret = tempSecret

	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return false, err
	}

	s.rdb.Del(ctx, "mfa_setup:"+userIDStr)

	return true, nil
}

func (s *authService) DisableMfa(ctx context.Context, userIDStr, code string) (bool, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return false, errors.New("invalid user ID")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return false, errors.New("user not found")
	}

	valid := totp.Validate(code, user.MfaSecret)
	if !valid {
		return false, errors.New("invalid verification code")
	}

	user.MfaEnabled = false
	user.MfaSecret = ""

	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return false, err
	}

	return true, nil
}

func (s *authService) VerifyMfaCode(ctx context.Context, userIDStr, code string) (bool, error) {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return false, errors.New("invalid user ID")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return false, errors.New("user not found")
	}

	return totp.Validate(code, user.MfaSecret), nil
}

func (s *authService) VerifyBackupCode(ctx context.Context, userID uuid.UUID, rawCode string) (bool, error) {
	codes, err := s.repo.GetUnusedBackupCodes(ctx, userID)
	if err != nil {
		return false, err
	}

	for _, c := range codes {
		err := bcrypt.CompareHashAndPassword([]byte(c.CodeHash), []byte(rawCode))
		if err == nil {
			if errMark := s.repo.MarkBackupCodeUsed(ctx, c.ID); errMark != nil {
				return false, errMark
			}
			return true, nil
		}
	}

	return false, nil
}

func (s *authService) GenerateBackupCodes(ctx context.Context, userID uuid.UUID) ([]string, error) {
	var rawCodes []string
	var modelsList []auth.MfaBackupCode

	for i := 0; i < 8; i++ {
		bytes := make([]byte, 4)
		if _, err := rand.Read(bytes); err != nil {
			return nil, err
		}
		rawCode := hex.EncodeToString(bytes)
		formattedCode := rawCode[:4] + "-" + rawCode[4:]
		rawCodes = append(rawCodes, formattedCode)

		hash, err := bcrypt.GenerateFromPassword([]byte(formattedCode), bcrypt.DefaultCost)
		if err != nil {
			return nil, err
		}

		modelsList = append(modelsList, auth.MfaBackupCode{
			UserID:   userID,
			CodeHash: string(hash),
			Used:     false,
		})
	}

	if err := s.repo.SaveBackupCodes(ctx, userID, modelsList); err != nil {
		return nil, err
	}

	return rawCodes, nil
}

func (s *authService) GenerateMfaToken(ctx context.Context, user *auth.User) (string, error) {
	claims := jwt.MapClaims{
		"sub":         user.ID.String(),
		"email":       user.Email,
		"mfa_pending": true,
		"exp":         time.Now().Add(time.Minute * 3).Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	secret := os.Getenv("APP_SECRET")
	return token.SignedString([]byte(secret))
}

// Token Rotation & Refresh Sessions

func (s *authService) CreateRefreshToken(ctx context.Context, userID uuid.UUID, clientID *uuid.UUID, ipAddress, userAgent string) (string, string, error) {
	bytes := make([]byte, 32)
	if _, err := rand.Read(bytes); err != nil {
		return "", "", err
	}
	rawToken := hex.EncodeToString(bytes)

	hash := sha256.Sum256([]byte(rawToken))
	hashedToken := hex.EncodeToString(hash[:])

	refreshToken := &auth.RefreshToken{
		TokenHash: hashedToken,
		UserID:    userID,
		ClientID:  clientID,
		IpAddress: ipAddress,
		UserAgent: userAgent,
		ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
	}

	history := &auth.LoginHistory{
		UserID:    userID,
		IpAddress: ipAddress,
		UserAgent: userAgent,
	}

	if err := s.repo.CreateRefreshToken(ctx, refreshToken, history); err != nil {
		return "", "", err
	}

	// Cache Session in Redis
	user, err := s.repo.FindUserByID(ctx, userID)
	if err == nil {
		var clientIDStr *string
		if clientID != nil {
			str := clientID.String()
			clientIDStr = &str
		}
		cached := auth.CachedSession{
			TokenHash: hashedToken,
			UserID:    userID.String(),
			Email:     user.Email,
			ClientID:  clientIDStr,
			UserAgent: userAgent,
			IpAddress: ipAddress,
			ExpiresAt: refreshToken.ExpiresAt,
			Revoked:   false,
		}
		sessionJSON, errMarshal := json.Marshal(cached)
		if errMarshal == nil {
			s.rdb.Set(ctx, "session:refresh_token:"+hashedToken, sessionJSON, 7*24*time.Hour)
		}
	}

	return rawToken, refreshToken.ID.String(), nil
}

func (s *authService) RefreshAccessToken(ctx context.Context, rawRefreshToken, ipAddress, userAgent string) (string, string, error) {
	hash := sha256.Sum256([]byte(rawRefreshToken))
	hashedToken := hex.EncodeToString(hash[:])

	var cached auth.CachedSession
	var user *auth.User
	cacheHit := false

	sessionJSON, err := s.rdb.Get(ctx, "session:refresh_token:"+hashedToken).Result()
	if err == nil {
		if errUnmarshal := json.Unmarshal([]byte(sessionJSON), &cached); errUnmarshal == nil {
			cacheHit = true
		}
	}

	if cacheHit {
		var errUser error
		uID, _ := uuid.Parse(cached.UserID)
		user, errUser = s.repo.FindUserByID(ctx, uID)
		if errUser != nil || user.Status != "active" {
			s.rdb.Del(ctx, "session:refresh_token:"+hashedToken)
			return "", "", errors.New("user account is inactive, suspended, or deleted")
		}

		if cached.Revoked {
			// Reuse Detected! Invalidate user sessions
			sessions, _ := s.repo.GetUserSessions(ctx, user.ID)
			for _, sess := range sessions {
				s.rdb.Del(ctx, "session:refresh_token:"+sess.TokenHash)
				s.rdb.Set(ctx, "session:revoked:"+sess.ID.String(), "1", time.Hour)
			}
			_ = s.repo.RevokeAllOtherSessions(ctx, user.ID, nil)
			s.rdb.Del(ctx, "session:refresh_token:"+hashedToken)
			return "", "", errors.New("refresh token reuse detected. all active sessions revoked for security")
		}

		if time.Now().After(cached.ExpiresAt) {
			s.rdb.Del(ctx, "session:refresh_token:"+hashedToken)
			return "", "", errors.New("refresh token has expired")
		}
	} else {
		// Fallback
		stored, errDb := s.repo.FindRefreshTokenByHash(ctx, hashedToken)
		if errDb != nil {
			return "", "", errors.New("invalid or expired refresh token")
		}

		user = &stored.User
		cached = auth.CachedSession{
			TokenHash: stored.TokenHash,
			UserID:    stored.UserID.String(),
			Email:     user.Email,
			ExpiresAt: stored.ExpiresAt,
			Revoked:   stored.Revoked,
		}

		if user.Status != "active" {
			return "", "", errors.New("user account is inactive, suspended, or deleted")
		}

		if stored.Revoked {
			sessions, _ := s.repo.GetUserSessions(ctx, stored.UserID)
			for _, sess := range sessions {
				s.rdb.Del(ctx, "session:refresh_token:"+sess.TokenHash)
				s.rdb.Set(ctx, "session:revoked:"+sess.ID.String(), "1", time.Hour)
			}
			_ = s.repo.RevokeAllOtherSessions(ctx, stored.UserID, nil)
			return "", "", errors.New("refresh token reuse detected. all active sessions revoked for security")
		}

		if time.Now().After(stored.ExpiresAt) {
			return "", "", errors.New("refresh token has expired")
		}
	}

	var clientID *uuid.UUID
	if cached.ClientID != nil {
		if parsed, errParse := uuid.Parse(*cached.ClientID); errParse == nil {
			clientID = &parsed
		}
	}

	userID, _ := uuid.Parse(cached.UserID)
	newRaw, sessionID, err := s.CreateRefreshToken(ctx, userID, clientID, ipAddress, userAgent)
	if err != nil {
		return "", "", err
	}

	newAccess, err := s.GenerateToken(ctx, user, "", sessionID)
	if err != nil {
		return "", "", err
	}

	// Revoke old token
	storedOld, errDb := s.repo.FindRefreshTokenByHash(ctx, hashedToken)
	if errDb == nil {
		storedOld.Revoked = true
		_ = s.repo.UpdateRefreshToken(ctx, storedOld)
	}

	s.rdb.Del(ctx, "session:refresh_token:"+hashedToken)

	return newAccess, newRaw, nil
}

func (s *authService) GetUserSessions(ctx context.Context, userID uuid.UUID) ([]auth.RefreshToken, error) {
	return s.repo.GetUserSessions(ctx, userID)
}

func (s *authService) RevokeSession(ctx context.Context, userID uuid.UUID, sessionID uuid.UUID) error {
	stored, err := s.repo.GetUserSessions(ctx, userID)
	if err != nil {
		return err
	}

	var match *auth.RefreshToken
	for _, sess := range stored {
		if sess.ID == sessionID {
			match = &sess
			break
		}
	}

	if match == nil {
		return errors.New("session not found")
	}

	match.Revoked = true
	if err := s.repo.UpdateRefreshToken(ctx, match); err != nil {
		return err
	}

	s.rdb.Del(ctx, "session:refresh_token:"+match.TokenHash)
	s.rdb.Set(ctx, "session:revoked:"+sessionID.String(), "1", time.Hour)

	return nil
}

func (s *authService) RevokeAllOtherSessions(ctx context.Context, userID uuid.UUID, currentSessionID *uuid.UUID) error {
	sessions, err := s.repo.GetUserSessions(ctx, userID)
	if err == nil {
		for _, sess := range sessions {
			if currentSessionID != nil && sess.ID == *currentSessionID {
				continue
			}
			s.rdb.Del(ctx, "session:refresh_token:"+sess.TokenHash)
			s.rdb.Set(ctx, "session:revoked:"+sess.ID.String(), "1", time.Hour)
		}
	}
	return s.repo.RevokeAllOtherSessions(ctx, userID, currentSessionID)
}

func (s *authService) GenerateToken(ctx context.Context, user *auth.User, scope string, sessionID string) (string, error) {
	return s.GenerateTokenWithDuration(ctx, user, scope, sessionID, time.Hour*1)
}

func (s *authService) GenerateTokenWithDuration(ctx context.Context, user *auth.User, scope string, sessionID string, duration time.Duration) (string, error) {
	roles, err := s.GetUserRoles(ctx, user.ID)
	if err != nil {
		roles = []string{"user"}
	}

	hasRolesScope := false
	if scope == "" {
		hasRolesScope = true
	} else {
		scopes := strings.Split(scope, " ")
		for _, sc := range scopes {
			if sc == "roles" || sc == "groups" {
				hasRolesScope = true
				break
			}
		}
	}

	claims := jwt.MapClaims{
		"sub":   user.ID.String(),
		"email": user.Email,
		"jti":   uuid.New().String(),
		"exp":   time.Now().Add(duration).Unix(),
	}

	if sessionID != "" {
		claims["sid"] = sessionID
	}

	if hasRolesScope {
		claims["roles"] = roles
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	secret := os.Getenv("APP_SECRET")
	if secret == "" {
		secret = "super-secret-key-backendify"
	}

	return token.SignedString([]byte(secret))
}

func (s *authService) GetUserRoles(ctx context.Context, userID uuid.UUID) ([]string, error) {
	return s.repo.GetUserRoles(ctx, userID)
}

// Clients Management

func (s *authService) GetClients(ctx context.Context, ownerID string) ([]auth.ClientDTO, error) {
	clients, err := s.repo.GetClients(ctx, ownerID)
	if err != nil {
		return nil, err
	}

	var dtos []auth.ClientDTO
	for _, c := range clients {
		urls, _ := s.repo.GetRedirectURLs(ctx, c.ID)
		var ownerIDStr *string
		if c.UserID != nil {
			str := c.UserID.String()
			ownerIDStr = &str
		}

		dtos = append(dtos, auth.ClientDTO{
			ID:             c.ID.String(),
			AppClientID:    c.AppClientID,
			ClientName:     c.ClientName,
			IsPkceRequired: c.IsPkceRequired,
			RedirectURLs:   urls,
			UserID:         ownerIDStr,
			CreatedAt:      c.CreatedAt.Format("2006-01-02 15:04:05"),
		})
	}

	return dtos, nil
}

func (s *authService) CreateClient(ctx context.Context, name, appClientID string, isPkceRequired bool, redirectURLs []string, ownerID *uuid.UUID) (*auth.Client, string, error) {
	if appClientID == "" {
		randStr, err := generateBase62String(24)
		if err != nil {
			return nil, "", err
		}
		appClientID = "cli_" + randStr
	} else {
		existing, _ := s.repo.FindClientByAppID(ctx, appClientID)
		if existing != nil {
			return nil, "", errors.New("client ID already registered")
		}
	}

	randSecret, err := generateBase62String(48)
	if err != nil {
		return nil, "", err
	}
	rawSecret := "sk_" + randSecret

	hashedSecret, err := generateArgon2idHash(rawSecret)
	if err != nil {
		return nil, "", err
	}

	client := &auth.Client{
		ClientName:       name,
		AppClientID:      appClientID,
		ClientSecretHash: hashedSecret,
		IsPkceRequired:   isPkceRequired,
		UserID:           ownerID,
	}

	if err := s.repo.CreateClient(ctx, client, redirectURLs); err != nil {
		return nil, "", err
	}

	return client, rawSecret, nil
}


func (s *authService) UpdateClient(ctx context.Context, id, name string, isPkceRequired bool, redirectURLs []string) error {
	clientUUID, err := uuid.Parse(id)
	if err != nil {
		return errors.New("invalid client ID")
	}

	client, err := s.repo.FindClientByID(ctx, clientUUID)
	if err != nil {
		return errors.New("client not found")
	}

	client.ClientName = name
	client.IsPkceRequired = isPkceRequired

	return s.repo.UpdateClient(ctx, client, redirectURLs)
}

func (s *authService) DeleteClient(ctx context.Context, id string) error {
	clientUUID, err := uuid.Parse(id)
	if err != nil {
		return errors.New("invalid client ID")
	}
	return s.repo.DeleteClient(ctx, clientUUID)
}

func (s *authService) ValidateClient(ctx context.Context, clientID, redirectURI string) (*auth.Client, error) {
	client, err := s.repo.FindClientByAppID(ctx, clientID)
	if err != nil {
		return nil, errors.New("client not found")
	}

	_, err = s.repo.FindRedirectURL(ctx, client.ID, redirectURI)
	if err != nil {
		return nil, errors.New("redirect URI not registered for this client")
	}

	return client, nil
}

func (s *authService) GetClientByAppID(ctx context.Context, clientID string) (*auth.Client, error) {
	client, err := s.repo.FindClientByAppID(ctx, clientID)
	if err != nil {
		return nil, errors.New("client not found")
	}
	return client, nil
}

func (s *authService) IsClientOwner(ctx context.Context, clientID, userID string) (bool, error) {
	clientUUID, err := uuid.Parse(clientID)
	if err != nil {
		return false, err
	}
	client, err := s.repo.FindClientByID(ctx, clientUUID)
	if err != nil {
		return false, err
	}
	if client.UserID == nil {
		return false, nil
	}
	return client.UserID.String() == userID, nil
}

func (s *authService) RegenerateClientSecret(ctx context.Context, clientID, ownerID string, isAdmin bool) (string, error) {
	clientUUID, err := uuid.Parse(clientID)
	if err != nil {
		return "", errors.New("invalid client ID")
	}

	client, err := s.repo.FindClientByID(ctx, clientUUID)
	if err != nil {
		return "", errors.New("client not found")
	}

	if !isAdmin && client.UserID != nil && client.UserID.String() != ownerID {
		return "", errors.New("unauthorized to manage this client")
	}

	randSecret, err := generateBase62String(48)
	if err != nil {
		return "", err
	}
	rawSecret := "sk_" + randSecret

	hashedSecret, err := generateArgon2idHash(rawSecret)
	if err != nil {
		return "", err
	}

	client.ClientSecretHash = hashedSecret
	if err := s.repo.UpdateClient(ctx, client, nil); err != nil {
		return "", err
	}

	return rawSecret, nil
}


// OIDC Flow Helpers

func (s *authService) CreateAuthorizationCode(ctx context.Context, userID, clientID uuid.UUID, challenge, method, scope string) (string, error) {
	bytes := make([]byte, 24)
	if _, err := rand.Read(bytes); err != nil {
		return "", err
	}
	code := hex.EncodeToString(bytes)

	authCode := &auth.AuthorizationCode{
		Code:                code,
		UserID:              userID,
		ClientID:            clientID,
		CodeChallenge:       challenge,
		CodeChallengeMethod: method,
		Scope:               scope,
		ExpiresAt:           time.Now().Add(5 * time.Minute),
	}

	if err := s.repo.CreateAuthorizationCode(ctx, authCode); err != nil {
		return "", err
	}

	return code, nil
}

func (s *authService) ExchangeCode(ctx context.Context, clientID, clientSecret, code, verifier, redirectURI string) (*auth.User, *auth.Client, string, error) {
	authCode, err := s.repo.FindAuthorizationCode(ctx, code)
	if err != nil {
		return nil, nil, "", errors.New("invalid authorization code")
	}

	// One-time use deletion
	_ = s.repo.DeleteAuthorizationCode(ctx, code)

	if time.Now().After(authCode.ExpiresAt) {
		return nil, nil, "", errors.New("authorization code expired")
	}

	if authCode.Client.AppClientID != clientID {
		return nil, nil, "", errors.New("client ID mismatch")
	}

	if authCode.Client.IsPkceRequired {
		if verifier == "" {
			return nil, nil, "", errors.New("code_verifier is required for PKCE")
		}
		if !verifyPKCE(verifier, authCode.CodeChallenge, authCode.CodeChallengeMethod) {
			return nil, nil, "", errors.New("invalid code_verifier (PKCE verification failed)")
		}
	} else {
		var err error
		if strings.HasPrefix(authCode.Client.ClientSecretHash, "$argon2id$") {
			var ok bool
			ok, err = compareArgon2idHash(authCode.Client.ClientSecretHash, clientSecret)
			if err == nil && !ok {
				err = errors.New("invalid client secret")
			}
		} else {
			err = bcrypt.CompareHashAndPassword([]byte(authCode.Client.ClientSecretHash), []byte(clientSecret))
		}
		if err != nil {
			return nil, nil, "", errors.New("invalid client secret")
		}
	}

	return &authCode.User, &authCode.Client, authCode.Scope, nil
}

func verifyPKCE(verifier, challenge, method string) bool {
	if method == "S256" {
		hash := sha256.Sum256([]byte(verifier))
		calculatedChallenge := base64.RawURLEncoding.EncodeToString(hash[:])
		return calculatedChallenge == challenge
	}
	return false
}

func (s *authService) SubmitConsent(ctx context.Context, userID uuid.UUID, clientID string, scopes []string) error {
	client, err := s.repo.FindClientByAppID(ctx, clientID)
	if err != nil {
		return errors.New("client not found")
	}

	for _, scName := range scopes {
		scope, err := s.repo.FindScopeByName(ctx, scName)
		if err != nil || scope == nil {
			continue
		}

		count, errCount := s.repo.CountUserAuthorizations(ctx, userID, client.ID, []string{scName})
		if errCount == nil && count == 0 {
			userAuth := &auth.UserAuthorization{
				UserID:   userID,
				ClientID: client.ID,
				ScopeID:  scope.ID,
			}
			_ = s.repo.CreateUserAuthorization(ctx, userAuth)
		}
	}

	return nil
}

// Admin Governance

func (s *authService) GetUsers(ctx context.Context) ([]auth.AdminUserDTO, error) {
	users, err := s.repo.GetUsers(ctx)
	if err != nil {
		return nil, err
	}

	var dtos []auth.AdminUserDTO
	for _, u := range users {
		roles, _ := s.repo.GetUserRoles(ctx, u.ID)
		dtos = append(dtos, auth.AdminUserDTO{
			ID:              u.ID.String(),
			Email:           u.Email,
			FullName:        u.Profile.FullName,
			AvatarUrl:       u.Profile.AvatarUrl,
			Status:          u.Status,
			IsEmailVerified: u.IsEmailVerified,
			MfaEnabled:      u.MfaEnabled,
			Roles:           roles,
			CreatedAt:       u.CreatedAt.Format("2006-01-02 15:04:05"),
		})
	}

	return dtos, nil
}

func (s *authService) UpdateUserRole(ctx context.Context, userIDStr string, roleName string, assign bool) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid user ID")
	}

	role, err := s.repo.FindRoleByName(ctx, roleName)
	if err != nil {
		return errors.New("role not found")
	}

	adminRole, _ := s.repo.FindRoleByName(ctx, "admin")
	var adminRoleID int
	if adminRole != nil {
		adminRoleID = adminRole.ID
	}

	removeAdmin := false
	if assign && roleName != "admin" {
		removeAdmin = true
	}

	err = s.repo.UpdateUserRole(ctx, userID, role.ID, assign, removeAdmin, adminRoleID)
	if err != nil {
		return err
	}

	s.rdb.Del(ctx, "user:cache:"+userIDStr)
	return nil
}

func (s *authService) UpdateUserStatus(ctx context.Context, userIDStr string, status string) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid user ID")
	}

	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return errors.New("user not found")
	}

	user.Status = status
	if err := s.repo.UpdateUser(ctx, user); err != nil {
		return err
	}

	s.rdb.Del(ctx, "user:cache:"+userIDStr)
	return nil
}

func (s *authService) DeleteUser(ctx context.Context, userIDStr string) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid user ID")
	}
	err = s.repo.DeleteUser(ctx, userID)
	if err != nil {
		return err
	}
	s.rdb.Del(ctx, "user:cache:"+userIDStr)
	return nil
}

func (s *authService) UnlockUser(ctx context.Context, userIDStr string) error {
	userID, err := uuid.Parse(userIDStr)
	if err != nil {
		return errors.New("invalid user ID")
	}
	user, err := s.repo.FindUserByID(ctx, userID)
	if err != nil {
		return errors.New("user not found")
	}
	return s.ResetFailedLoginAttempts(ctx, user.Email)
}

func (s *authService) GetAuditLogs(ctx context.Context, page, limit int, action, search string) (*auth.AuditLogsResponse, error) {
	logs, total, err := s.repo.GetAuditLogs(ctx, page, limit, action, search)
	if err != nil {
		return nil, err
	}

	totalPages := int(math.Ceil(float64(total) / float64(limit)))
	if totalPages == 0 {
		totalPages = 1
	}

	return &auth.AuditLogsResponse{
		Logs:       logs,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// Security Auditor / GDPR hashing

func HashEmailGDPR(email string) string {
	if email == "" {
		return ""
	}
	secret := os.Getenv("APP_SECRET")
	if secret == "" {
		secret = "default_secure_audit_salt"
	}
	h := hmac.New(sha256.New, []byte(secret))
	h.Write([]byte(email))
	return hex.EncodeToString(h.Sum(nil))
}

func (s *authService) LogSecurityEvent(ctx context.Context, actorID, action, email, ip, userAgent, details string) {
	emailHash := HashEmailGDPR(email)

	logEntry := map[string]interface{}{
		"timestamp":  time.Now().UTC().Format(time.RFC3339),
		"actor_id":   actorID,
		"action":     action,
		"email_hash": emailHash,
		"ip_address": ip,
		"user_agent": userAgent,
		"details":    details,
	}

	jsonData, err := json.Marshal(logEntry)
	if err == nil {
		log.Printf("[AUDIT_JSON] %s", string(jsonData))
	}

	event := &auth.AuditEvent{
		Timestamp: time.Now(),
		ActorID:   actorID,
		Action:    action,
		EmailHash: emailHash,
		IpAddress: ip,
		UserAgent: userAgent,
		Details:   details,
	}
	_ = s.repo.CreateAuditEvent(ctx, event)
}
