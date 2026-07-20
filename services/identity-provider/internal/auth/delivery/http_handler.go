package delivery

import (
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"backendify-ecosystem/services/identity-provider/internal/auth"
	"backendify-ecosystem/services/identity-provider/internal/config"
	"backendify-ecosystem/services/identity-provider/internal/platform/validator"

	"github.com/gofiber/fiber/v3"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type HttpHandler struct {
	svc auth.Service
}

func NewHttpHandler(svc auth.Service) *HttpHandler {
	return &HttpHandler{svc: svc}
}

// Helper methods

func (h *HttpHandler) sendSuccess(c fiber.Ctx, status int, msg string, data interface{}) error {
	return c.Status(status).JSON(fiber.Map{
		"success": true,
		"message": msg,
		"data":    data,
	})
}

func (h *HttpHandler) sendError(c fiber.Ctx, status int, msg string) error {
	return c.Status(status).JSON(fiber.Map{
		"success": false,
		"message": msg,
	})
}

func (h *HttpHandler) auditLog(c fiber.Ctx, action, email, actorID, details string) {
	h.svc.LogSecurityEvent(c.Context(), actorID, action, email, c.IP(), c.Get("User-Agent"), details)
}

func (h *HttpHandler) getLocalString(c fiber.Ctx, key string) string {
	v := c.Locals(key)
	if v == nil {
		return ""
	}
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

func appURL() string {
	if u := os.Getenv("APP_URL"); u != "" {
		return u
	}
	return "http://localhost:8800"
}

// --- Requests Schemas ---

type RegisterRequest struct {
	Email        string `json:"email"`
	Password     string `json:"password"`
	CaptchaToken string `json:"captcha_token"`
}

type VerifyEmailRequest struct {
	Email string `json:"email"`
	OTP   string `json:"otp"`
}

type ResendOtpRequest struct {
	Email string `json:"email"`
}

type LoginRequest struct {
	Email        string `json:"email"`
	Password     string `json:"password"`
	CaptchaToken string `json:"captcha_token"`
	RememberMe   bool   `json:"remember_me"`
}

type TokenRequest struct {
	GrantType    string `json:"grant_type" form:"grant_type"`
	ClientID     string `json:"client_id" form:"client_id"`
	ClientSecret string `json:"client_secret" form:"client_secret"`
	Code         string `json:"code" form:"code"`
	RedirectURI  string `json:"redirect_uri" form:"redirect_uri"`
	CodeVerifier string `json:"code_verifier" form:"code_verifier"`
	RefreshToken string `json:"refresh_token" form:"refresh_token"`
}

type ConsentRequest struct {
	ClientID string   `json:"client_id"`
	Scopes   []string `json:"scopes"`
}

type UpdateProfileRequest struct {
	FullName  string `json:"full_name"`
	AvatarUrl string `json:"avatar_url"`
	Bio       string `json:"bio"`
}

type ForgotPasswordRequest struct {
	Email string `json:"email"`
}

type ResetPasswordRequest struct {
	Email       string `json:"email"`
	OTP         string `json:"otp"`
	NewPassword string `json:"new_password"`
}

type EmailChangeStep1VerifyRequest struct {
	OTP string `json:"otp"`
}

type EmailChangeStep2CheckRequest struct {
	TempToken string `json:"temp_token"`
	NewEmail  string `json:"new_email"`
}

type EmailChangeStep3ConfirmRequest struct {
	TempToken string `json:"temp_token"`
	OTP       string `json:"otp"`
}

type ChangePasswordStep1Request struct {
	OldPassword string `json:"old_password"`
}

type ChangePasswordStep2Request struct {
	TempToken string `json:"temp_token"`
	Code      string `json:"code"`
}

type ChangePasswordStep3Request struct {
	TempToken   string `json:"temp_token"`
	NewPassword string `json:"new_password"`
}

type MfaCodeRequest struct {
	Code string `json:"code"`
}

type MfaLoginRequest struct {
	MfaToken   string `json:"mfa_token"`
	Code       string `json:"code"`
	RememberMe bool   `json:"remember_me"`
}

type CreateNotificationRequest struct {
	Text string `json:"text"`
}

type CreateClientRequest struct {
	ClientName     string   `json:"client_name"`
	IsPkceRequired bool     `json:"is_pkce_required"`
	RedirectURLs   []string `json:"redirect_urls"`
}

type UpdateClientRequest struct {
	ClientName     string   `json:"client_name"`
	IsPkceRequired bool     `json:"is_pkce_required"`
	RedirectURLs   []string `json:"redirect_urls"`
}

type UpdateUserRoleRequest struct {
	RoleName string `json:"role_name"`
	Assign   bool   `json:"assign"`
}

type UpdateUserStatusRequest struct {
	Status string `json:"status"`
}

// --- Core Auth Endpoints ---

func (h *HttpHandler) Register(c fiber.Ctx) error {
	var req RegisterRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	validCaptcha, errCaptcha := h.svc.VerifyCaptcha(c.Context(), req.CaptchaToken, "register")
	if errCaptcha != nil || !validCaptcha {
		h.auditLog(c, "REGISTER_FAILED_CAPTCHA", req.Email, "", "")
		return h.sendError(c, fiber.StatusBadRequest, "Captcha verification failed. Please try again.")
	}

	if !validator.IsValidEmail(req.Email) {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid email format")
	}

	if !validator.IsValidPassword(req.Password) {
		return h.sendError(c, fiber.StatusBadRequest, "Password must be at least 8 characters and contain upper, lower, number, and special character")
	}

	user, err := h.svc.RegisterUser(c.Context(), req.Email, req.Password)
	if err != nil {
		if err.Error() == "email already registered" {
			h.auditLog(c, "REGISTER_FAILED_DUPLICATE", req.Email, "", "")
			return h.sendError(c, fiber.StatusConflict, "Email is already registered")
		}
		h.auditLog(c, "REGISTER_FAILED", req.Email, "", err.Error())
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to register user")
	}

	_, _ = h.svc.SendVerificationOTP(c.Context(), req.Email)

	h.auditLog(c, "REGISTER_SUCCESS", req.Email, user.ID.String(), "")

	return h.sendSuccess(c, fiber.StatusCreated, "User registered successfully. Please verify your email.", fiber.Map{
		"user_id": user.ID,
		"email":   user.Email,
	})
}

func (h *HttpHandler) VerifyEmail(c fiber.Ctx) error {
	var req VerifyEmailRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.Email == "" || req.OTP == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Email and OTP are required")
	}

	success, err := h.svc.VerifyOTP(c.Context(), req.Email, req.OTP)
	if err != nil || !success {
		h.auditLog(c, "EMAIL_VERIFY_FAILED", req.Email, "", err.Error())
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "EMAIL_VERIFY_SUCCESS", req.Email, "", "")

	return h.sendSuccess(c, fiber.StatusOK, "Email verified successfully. You can now sign in.", nil)
}

func (h *HttpHandler) ResendOTP(c fiber.Ctx) error {
	var req ResendOtpRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.Email == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Email is required")
	}

	var user auth.User
	if err := config.DB.Where("email = ?", req.Email).First(&user).Error; err != nil {
		h.auditLog(c, "RESEND_OTP_EMAIL_NOT_FOUND", req.Email, "", "")
		return h.sendSuccess(c, fiber.StatusOK, "If your email is registered and unverified, a new verification code has been sent.", nil)
	}

	if user.IsEmailVerified {
		h.auditLog(c, "RESEND_OTP_ALREADY_VERIFIED", req.Email, user.ID.String(), "")
		return h.sendError(c, fiber.StatusBadRequest, "Email is already verified. You can log in directly.")
	}

	_, err := h.svc.SendVerificationOTP(c.Context(), req.Email)
	if err != nil {
		h.auditLog(c, "RESEND_OTP_FAILED", req.Email, user.ID.String(), err.Error())
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to send verification code")
	}

	h.auditLog(c, "RESEND_OTP_SUCCESS", req.Email, user.ID.String(), "")
	return h.sendSuccess(c, fiber.StatusOK, "Verification code resent successfully. Please check your email.", nil)
}

func (h *HttpHandler) Login(c fiber.Ctx) error {
	var req LoginRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	validCaptcha, errCaptcha := h.svc.VerifyCaptcha(c.Context(), req.CaptchaToken, "login")
	if errCaptcha != nil || !validCaptcha {
		h.auditLog(c, "LOGIN_FAILED_CAPTCHA", req.Email, "", "")
		return h.sendError(c, fiber.StatusBadRequest, "Captcha verification failed. Please try again.")
	}

	attempts, err := h.svc.GetFailedLoginAttempts(c.Context(), req.Email)
	if err != nil {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"success": false,
			"message": "Authentication services are temporarily unavailable.",
		})
	}

	if attempts >= 5 {
		ttl, _ := h.svc.GetLockoutTTL(c.Context(), req.Email)
		minutes := int(ttl.Minutes())
		seconds := int(ttl.Seconds()) % 60
		msg := fmt.Sprintf("Account locked. Try again in %d minutes and %d seconds.", minutes, seconds)
		h.auditLog(c, "LOGIN_BLOCKED_LOCKOUT", req.Email, "", fmt.Sprintf("Lockout remaining: %s", ttl.String()))
		return c.Status(fiber.StatusLocked).JSON(fiber.Map{
			"success":     false,
			"message":     msg,
			"retry_after": int(ttl.Seconds()),
		})
	}

	user, err := h.svc.AuthenticateUser(c.Context(), req.Email, req.Password)
	if err != nil {
		newAttempts, _ := h.svc.IncrementFailedLoginAttempts(c.Context(), req.Email)
		h.auditLog(c, "LOGIN_FAILED", req.Email, "", fmt.Sprintf("Failed attempts: %d", newAttempts))
		return h.sendError(c, fiber.StatusUnauthorized, err.Error())
	}

	if !user.IsEmailVerified {
		h.auditLog(c, "LOGIN_BLOCKED_UNVERIFIED", req.Email, user.ID.String(), "")
		return h.sendError(c, fiber.StatusForbidden, "Please verify your email address first.")
	}

	_ = h.svc.ResetFailedLoginAttempts(c.Context(), req.Email)

	if user.MfaEnabled {
		mfaToken, err := h.svc.GenerateMfaToken(c.Context(), user)
		if err != nil {
			return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate MFA token")
		}
		h.auditLog(c, "LOGIN_MFA_REQUIRED", req.Email, user.ID.String(), "")
		return h.sendSuccess(c, fiber.StatusOK, "MFA verification required", fiber.Map{
			"mfa_required": true,
			"mfa_token":    mfaToken,
			"email":        user.Email,
		})
	}

	refreshToken, sessionID, err := h.svc.CreateRefreshToken(c.Context(), user.ID, nil, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate refresh token")
	}

	token, err := h.svc.GenerateToken(c.Context(), user, "", sessionID)
	if err != nil {
		config.DB.Where("id = ?", sessionID).Delete(&auth.RefreshToken{})
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate token")
	}

	cookieDuration := 24 * time.Hour
	if req.RememberMe {
		cookieDuration = 7 * 24 * time.Hour
	}

	cookieToken, errCookie := h.svc.GenerateTokenWithDuration(c.Context(), user, "", sessionID, cookieDuration)
	if errCookie != nil {
		cookieToken = token
	}

	c.Cookie(&fiber.Cookie{
		Name:     "jwt",
		Value:    cookieToken,
		Expires:  time.Now().Add(cookieDuration),
		HTTPOnly: true,
		Secure:   false,
		SameSite: "Lax",
	})

	h.auditLog(c, "LOGIN_SUCCESS", req.Email, user.ID.String(), "")

	return h.sendSuccess(c, fiber.StatusOK, "Login successful", fiber.Map{
		"access_token":  token,
		"refresh_token": refreshToken,
	})
}

func (h *HttpHandler) Logout(c fiber.Ctx) error {
	var tokenStr string
	authHeader := c.Get("Authorization")
	if authHeader != "" {
		parts := strings.Split(authHeader, " ")
		if len(parts) == 2 && parts[0] == "Bearer" {
			tokenStr = parts[1]
		}
	}
	if tokenStr == "" {
		tokenStr = c.Cookies("jwt")
	}

	if tokenStr != "" {
		secret := os.Getenv("APP_SECRET")
		if secret == "" {
			secret = "super-secret-key-backendify"
		}
		token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
			return []byte(secret), nil
		})
		if err == nil && token.Valid {
			if claims, ok := token.Claims.(jwt.MapClaims); ok {
				if jti, ok := claims["jti"].(string); ok && jti != "" {
					if expVal, ok := claims["exp"].(float64); ok {
						remaining := time.Until(time.Unix(int64(expVal), 0))
						if remaining > 0 {
							config.RedisClient.Set(c.Context(), "blacklist:jwt:"+jti, "1", remaining)
						}
					}
				}

				var userID uuid.UUID
				var sessionID uuid.UUID
				if subStr, ok := claims["sub"].(string); ok {
					userID, _ = uuid.Parse(subStr)
				}
				if sidStr, ok := claims["sid"].(string); ok {
					sessionID, _ = uuid.Parse(sidStr)
				}

				if userID != uuid.Nil && sessionID != uuid.Nil {
					_ = h.svc.RevokeSession(c.Context(), userID, sessionID)
				}
			}
		}
	}

	c.Cookie(&fiber.Cookie{
		Name:     "jwt",
		Value:    "",
		Expires:  time.Now().Add(-1 * time.Hour),
		HTTPOnly: true,
		Secure:   false,
		SameSite: "Lax",
	})

	h.auditLog(c, "USER_LOGOUT_SUCCESS", "", "", "")
	return h.sendSuccess(c, fiber.StatusOK, "Logged out successfully from session", nil)
}

// --- OIDC / OAuth2 Endpoints ---

func (h *HttpHandler) Authorize(c fiber.Ctx) error {
	clientID := c.Query("client_id")
	redirectURI := c.Query("redirect_uri")
	responseType := c.Query("response_type")
	scope := c.Query("scope")
	state := c.Query("state")
	codeChallenge := c.Query("code_challenge")
	codeChallengeMethod := c.Query("code_challenge_method")

	if clientID == "" || redirectURI == "" || responseType != "code" {
		return h.sendError(c, fiber.StatusBadRequest, "Missing or invalid client_id, redirect_uri, or response_type")
	}

	client, err := h.svc.ValidateClient(c.Context(), clientID, redirectURI)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	if client.IsPkceRequired {
		if codeChallenge == "" {
			return h.sendError(c, fiber.StatusBadRequest, "code_challenge is required for PKCE-enabled clients")
		}
		if codeChallengeMethod != "S256" {
			return h.sendError(c, fiber.StatusBadRequest, "Only S256 code_challenge_method is supported")
		}
	}

	var tokenStr string
	if cookie := c.Cookies("jwt"); cookie != "" {
		tokenStr = cookie
	}
	if authHeader := c.Get("Authorization"); authHeader != "" {
		parts := strings.Split(authHeader, " ")
		if len(parts) == 2 && parts[0] == "Bearer" {
			tokenStr = parts[1]
		}
	}
	if qToken := c.Query("token"); qToken != "" {
		tokenStr = qToken
	}

	frontendURL := os.Getenv("FRONTEND_URL")
	if frontendURL == "" {
		frontendURL = "http://localhost:7501"
	}

	if tokenStr == "" {
		loginURL := fmt.Sprintf("%s/login?client_id=%s&redirect_uri=%s&response_type=%s&scope=%s&state=%s&code_challenge=%s&code_challenge_method=%s",
			frontendURL, clientID, redirectURI, responseType, scope, state, codeChallenge, codeChallengeMethod)
		return c.Redirect().To(loginURL)
	}

	secret := os.Getenv("APP_SECRET")
	if secret == "" {
		secret = "super-secret-key-backendify"
	}
	token, err := jwt.Parse(tokenStr, func(t *jwt.Token) (interface{}, error) {
		return []byte(secret), nil
	})

	if err != nil || !token.Valid {
		loginURL := fmt.Sprintf("%s/login?client_id=%s&redirect_uri=%s&response_type=%s&scope=%s&state=%s&code_challenge=%s&code_challenge_method=%s",
			frontendURL, clientID, redirectURI, responseType, scope, state, codeChallenge, codeChallengeMethod)
		return c.Redirect().To(loginURL)
	}

	claims, _ := token.Claims.(jwt.MapClaims)
	userIDStr := claims["sub"].(string)
	userID, _ := uuid.Parse(userIDStr)

	requestedScopes := strings.Fields(scope)
	supportedScopes := map[string]bool{"openid": true, "email": true, "profile": true, "roles": true}
	var uniqueRequested []string
	seen := make(map[string]bool)
	for _, s := range requestedScopes {
		if supportedScopes[s] && !seen[s] {
			seen[s] = true
			uniqueRequested = append(uniqueRequested, s)
		}
	}
	if len(uniqueRequested) == 0 {
		uniqueRequested = []string{"openid"}
	}

	var grantedCount int64
	if err := config.DB.Model(&auth.UserAuthorization{}).
		Joins("JOIN scopes ON scopes.id = user_authorizations.scope_id").
		Where("user_authorizations.user_id = ? AND user_authorizations.client_id = ? AND scopes.scope_name IN ?", userID, client.ID, uniqueRequested).
		Count(&grantedCount).Error; err != nil {
		grantedCount = 0
	}

	if int(grantedCount) < len(uniqueRequested) {
		consentURL := fmt.Sprintf("%s/consent?client_id=%s&redirect_uri=%s&response_type=%s&scope=%s&state=%s&code_challenge=%s&code_challenge_method=%s",
			frontendURL, clientID, redirectURI, responseType, scope, state, codeChallenge, codeChallengeMethod)
		return c.Redirect().To(consentURL)
	}

	code, err := h.svc.CreateAuthorizationCode(c.Context(), userID, client.ID, codeChallenge, codeChallengeMethod, scope)
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to create authorization code")
	}

	redirectURL := fmt.Sprintf("%s?code=%s", redirectURI, code)
	if state != "" {
		redirectURL = fmt.Sprintf("%s&state=%s", redirectURL, state)
	}

	return c.Redirect().To(redirectURL)
}

func (h *HttpHandler) Token(c fiber.Ctx) error {
	var req TokenRequest
	// Bind supports both form values and JSON body!
	if err := c.Bind().JSON(&req); err != nil || req.GrantType == "" {
		req.GrantType = c.FormValue("grant_type")
		req.ClientID = c.FormValue("client_id")
		req.ClientSecret = c.FormValue("client_secret")
		req.Code = c.FormValue("code")
		req.RedirectURI = c.FormValue("redirect_uri")
		req.CodeVerifier = c.FormValue("code_verifier")
		req.RefreshToken = c.FormValue("refresh_token")
	}

	if req.GrantType != "authorization_code" && req.GrantType != "refresh_token" {
		return h.sendError(c, fiber.StatusBadRequest, "Unsupported grant_type. Supported types: 'authorization_code', 'refresh_token'.")
	}

	if req.GrantType == "refresh_token" {
		if req.RefreshToken == "" {
			return h.sendError(c, fiber.StatusBadRequest, "Missing refresh_token")
		}

		accessToken, newRefreshToken, err := h.svc.RefreshAccessToken(c.Context(), req.RefreshToken, c.IP(), c.Get("User-Agent"))
		if err != nil {
			return h.sendError(c, fiber.StatusBadRequest, err.Error())
		}

		return c.JSON(fiber.Map{
			"access_token":  accessToken,
			"refresh_token": newRefreshToken,
			"token_type":    "Bearer",
			"expires_in":    3600,
		})
	}

	if req.ClientID == "" || req.Code == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Missing client_id or code")
	}

	user, client, scope, err := h.svc.ExchangeCode(c.Context(), req.ClientID, req.ClientSecret, req.Code, req.CodeVerifier, req.RedirectURI)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	refreshToken, sessionID, err := h.svc.CreateRefreshToken(c.Context(), user.ID, &client.ID, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate refresh token")
	}

	accessToken, err := h.svc.GenerateToken(c.Context(), user, scope, sessionID)
	if err != nil {
		config.DB.Where("id = ?", sessionID).Delete(&auth.RefreshToken{})
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate access token")
	}

	idTokenClaims := jwt.MapClaims{
		"iss":   appURL(),
		"sub":   user.ID.String(),
		"aud":   client.AppClientID,
		"email": user.Email,
		"exp":   time.Now().Add(time.Hour * 1).Unix(),
		"iat":   time.Now().Unix(),
	}

	if scope != "" {
		scopes := strings.Split(scope, " ")
		for _, sc := range scopes {
			if sc == "roles" || sc == "groups" {
				roles, err := h.svc.GetUserRoles(c.Context(), user.ID)
				if err == nil {
					idTokenClaims["roles"] = roles
				}
				break
			}
		}
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, idTokenClaims)
	secret := os.Getenv("APP_SECRET")
	if secret == "" {
		secret = "super-secret-key-backendify"
	}
	idToken, err := token.SignedString([]byte(secret))
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate ID token")
	}

	responseScope := "openid email profile"
	if scope != "" {
		responseScope = scope
	}

	return c.JSON(fiber.Map{
		"access_token":  accessToken,
		"id_token":      idToken,
		"refresh_token": refreshToken,
		"token_type":    "Bearer",
		"expires_in":    3600,
		"scope":         responseScope,
	})
}

func (h *HttpHandler) UserInfo(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	userID, _ := uuid.Parse(userIDStr)
	profile, err := h.svc.GetUserProfile(c.Context(), userIDStr)
	if err != nil {
		return h.sendError(c, fiber.StatusNotFound, "User profile not found")
	}

	var user auth.User
	err = config.DB.Where("id = ?", userID).First(&user).Error
	var email string
	var verified bool
	if err == nil {
		email = user.Email
		verified = user.IsEmailVerified
	}

	response := fiber.Map{
		"sub":            userIDStr,
		"email":          email,
		"email_verified": verified,
	}

	if profile.UserID != uuid.Nil {
		response["name"] = profile.FullName
		response["picture"] = profile.AvatarUrl
		response["bio"] = profile.Bio
	}

	if roles := c.Locals("roles"); roles != nil {
		response["roles"] = roles
	}

	return c.JSON(response)
}

func (h *HttpHandler) OpenIDConfiguration(c fiber.Ctx) error {
	base := appURL()
	return c.JSON(fiber.Map{
		"issuer":                                base,
		"authorization_endpoint":                base + "/oauth/authorize",
		"token_endpoint":                        base + "/oauth/token",
		"userinfo_endpoint":                     base + "/api/userinfo",
		"jwks_uri":                              base + "/.well-known/jwks.json",
		"response_types_supported":              []string{"code"},
		"subject_types_supported":               []string{"public"},
		"id_token_signing_alg_values_supported": []string{"HS256"},
		"scopes_supported":                      []string{"openid", "email", "profile", "roles"},
	})
}

func (h *HttpHandler) SubmitConsent(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}
	userID, _ := uuid.Parse(userIDStr)

	var req ConsentRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.ClientID == "" {
		return h.sendError(c, fiber.StatusBadRequest, "client_id is required")
	}

	if err := h.svc.SubmitConsent(c.Context(), userID, req.ClientID, req.Scopes); err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, err.Error())
	}

	return h.sendSuccess(c, fiber.StatusOK, "Consent registered successfully", nil)
}

func (h *HttpHandler) GetClientPublicInfo(c fiber.Ctx) error {
	clientID := c.Params("client_id")
	if clientID == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Client ID is required")
	}

	var client auth.Client
	err := config.DB.Where("client_id = ?", clientID).First(&client).Error
	if err != nil {
		return h.sendError(c, fiber.StatusNotFound, "Client not found")
	}

	return h.sendSuccess(c, fiber.StatusOK, "Client details retrieved", fiber.Map{
		"client_name": client.ClientName,
		"client_id":   client.AppClientID,
	})
}

// --- Profiles Endpoints ---

func (h *HttpHandler) GetProfile(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	profile, err := h.svc.GetUserProfile(c.Context(), userIDStr)
	if err != nil {
		return h.sendError(c, fiber.StatusNotFound, err.Error())
	}

	var user auth.User
	if err := config.DB.Where("id = ?", userIDStr).First(&user).Error; err != nil {
		return h.sendError(c, fiber.StatusNotFound, "User not found")
	}

	roles, err := h.svc.GetUserRoles(c.Context(), user.ID)
	if err != nil {
		roles = []string{"user"}
	}

	return h.sendSuccess(c, fiber.StatusOK, "Profile retrieved successfully", fiber.Map{
		"user_id":     userIDStr,
		"profile":     profile,
		"mfa_enabled": user.MfaEnabled,
		"email":       user.Email,
		"roles":       roles,
	})
}

func (h *HttpHandler) UpdateProfile(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req UpdateProfileRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	profile, err := h.svc.UpdateUserProfile(c.Context(), userIDStr, req.FullName, req.AvatarUrl, req.Bio)
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to update profile")
	}

	return h.sendSuccess(c, fiber.StatusOK, "Profile updated successfully", profile)
}

func (h *HttpHandler) ForgotPassword(c fiber.Ctx) error {
	var req ForgotPasswordRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.Email == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Email is required")
	}

	limitKey := "rate_limit:forgot_password:" + req.Email
	count, err := config.RedisClient.Incr(c.Context(), limitKey).Result()
	if err == nil {
		if count == 1 {
			config.RedisClient.Expire(c.Context(), limitKey, 5*time.Minute)
		}
		if count > 3 {
			log.Printf("[SECURITY ALERT] Forgot password rate limit exceeded for email: %s, IP: %s", req.Email, c.IP())
			return h.sendError(c, fiber.StatusTooManyRequests, "Too many password reset requests. Please try again in 5 minutes.")
		}
	}

	var user auth.User
	if err := config.DB.Where("email = ?", req.Email).First(&user).Error; err != nil {
		h.auditLog(c, "FORGOT_PASSWORD_NOT_FOUND", req.Email, "", "")
		return h.sendSuccess(c, fiber.StatusOK, "If your email is registered, you will receive a reset code shortly.", nil)
	}

	if _, err := h.svc.SendPasswordResetOTP(c.Context(), req.Email); err != nil {
		h.auditLog(c, "FORGOT_PASSWORD_SEND_FAILED", req.Email, user.ID.String(), err.Error())
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to send reset code.")
	}

	h.auditLog(c, "FORGOT_PASSWORD_OTP_SENT", req.Email, user.ID.String(), "")
	return h.sendSuccess(c, fiber.StatusOK, "If your email is registered, you will receive a reset code shortly.", nil)
}

func (h *HttpHandler) ResetPassword(c fiber.Ctx) error {
	var req ResetPasswordRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.Email == "" || req.OTP == "" || req.NewPassword == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Email, OTP, and new password are required")
	}

	if !validator.IsValidPassword(req.NewPassword) {
		return h.sendError(c, fiber.StatusBadRequest, "Password complexity requirements not met")
	}

	if err := h.svc.ResetPassword(c.Context(), req.Email, req.OTP, req.NewPassword); err != nil {
		h.auditLog(c, "RESET_PASSWORD_FAILED", req.Email, "", err.Error())
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "RESET_PASSWORD_SUCCESS", req.Email, "", "")
	return h.sendSuccess(c, fiber.StatusOK, "Password reset successfully.", nil)
}

// --- High Security Email Change (3-step) ---

func (h *HttpHandler) InitiateEmailChangeStep1(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	otpVal, err := h.svc.InitiateEmailChangeStep1(c.Context(), userIDStr)
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, err.Error())
	}

	h.auditLog(c, "INITIATE_EMAIL_CHANGE_STEP1", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "Verification OTP sent to your current email.", fiber.Map{"otp": otpVal})
}

func (h *HttpHandler) VerifyEmailChangeStep1(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req EmailChangeStep1VerifyRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	tempToken, err := h.svc.VerifyEmailChangeStep1(c.Context(), userIDStr, req.OTP)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "VERIFY_EMAIL_CHANGE_STEP1_SUCCESS", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "Current email verified successfully.", fiber.Map{"temp_token": tempToken})
}

func (h *HttpHandler) CheckNewEmailStep2(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req EmailChangeStep2CheckRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if !validator.IsValidEmail(req.NewEmail) {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid email format")
	}

	otpVal, err := h.svc.CheckNewEmailStep2(c.Context(), userIDStr, req.TempToken, req.NewEmail)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "CHECK_NEW_EMAIL_STEP2_SUCCESS", req.NewEmail, userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "OTP code sent to your new email address.", fiber.Map{"otp": otpVal})
}

func (h *HttpHandler) ConfirmEmailChangeStep3(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req EmailChangeStep3ConfirmRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	err := h.svc.ConfirmEmailChangeStep3(c.Context(), userIDStr, req.TempToken, req.OTP)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "CONFIRM_EMAIL_CHANGE_STEP3_SUCCESS", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "Email updated successfully.", nil)
}

// --- High Security Password Change (3-step) ---

func (h *HttpHandler) ChangePasswordStep1(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req ChangePasswordStep1Request
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	mfaRequired, tempToken, err := h.svc.ChangePasswordStep1Verify(c.Context(), userIDStr, req.OldPassword)
	if err != nil {
		h.auditLog(c, "CHANGE_PASSWORD_STEP1_FAILED", "", userIDStr, err.Error())
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "CHANGE_PASSWORD_STEP1_SUCCESS", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "Old password verified.", fiber.Map{
		"mfa_required": mfaRequired,
		"temp_token":   tempToken,
	})
}

func (h *HttpHandler) ChangePasswordStep2Mfa(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req ChangePasswordStep2Request
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	err := h.svc.ChangePasswordStep2VerifyMFA(c.Context(), userIDStr, req.TempToken, req.Code)
	if err != nil {
		h.auditLog(c, "CHANGE_PASSWORD_STEP2_FAILED", "", userIDStr, err.Error())
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "CHANGE_PASSWORD_STEP2_SUCCESS", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "MFA code verified.", fiber.Map{"temp_token": req.TempToken})
}

func (h *HttpHandler) ChangePasswordStep3Update(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req ChangePasswordStep3Request
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	err := h.svc.ChangePasswordStep3Update(c.Context(), userIDStr, req.TempToken, req.NewPassword)
	if err != nil {
		h.auditLog(c, "CHANGE_PASSWORD_STEP3_FAILED", "", userIDStr, err.Error())
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "CHANGE_PASSWORD_STEP3_SUCCESS", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "Password updated successfully. All other active sessions terminated.", nil)
}

// --- MFA Management Endpoints ---

func (h *HttpHandler) SetupMfa(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	email := h.getLocalString(c, "email")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	secret, urlVal, err := h.svc.GenerateMfaSetup(c.Context(), userIDStr, email)
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, err.Error())
	}

	return h.sendSuccess(c, fiber.StatusOK, "MFA setup initiated.", fiber.Map{
		"secret": secret,
		"url":    urlVal,
	})
}

func (h *HttpHandler) EnableMfa(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req MfaCodeRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	success, err := h.svc.EnableMfa(c.Context(), userIDStr, req.Code)
	if err != nil || !success {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	parsed, _ := uuid.Parse(userIDStr)
	backupCodes, _ := h.svc.GenerateBackupCodes(c.Context(), parsed)

	return h.sendSuccess(c, fiber.StatusOK, "MFA enabled successfully.", fiber.Map{
		"backup_codes": backupCodes,
	})
}

func (h *HttpHandler) DisableMfa(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	var req MfaCodeRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	success, err := h.svc.DisableMfa(c.Context(), userIDStr, req.Code)
	if err != nil || !success {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	return h.sendSuccess(c, fiber.StatusOK, "MFA disabled successfully.", nil)
}

func (h *HttpHandler) VerifyMfaLogin(c fiber.Ctx) error {
	var req MfaLoginRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.MfaToken == "" || req.Code == "" {
		return h.sendError(c, fiber.StatusBadRequest, "MFA token and verification code are required")
	}

	secret := os.Getenv("APP_SECRET")
	if secret == "" {
		secret = "super-secret-key-backendify"
	}
	token, err := jwt.Parse(req.MfaToken, func(t *jwt.Token) (interface{}, error) {
		return []byte(secret), nil
	})

	if err != nil || !token.Valid {
		h.auditLog(c, "MFA_LOGIN_FAILED_EXPIRED_TOKEN", "", "", "")
		return h.sendError(c, fiber.StatusUnauthorized, "MFA session expired or invalid")
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok || claims["mfa_pending"] != true {
		h.auditLog(c, "MFA_LOGIN_FAILED_INVALID_TOKEN", "", "", "")
		return h.sendError(c, fiber.StatusUnauthorized, "Invalid MFA token claims")
	}

	userIDStr := claims["sub"].(string)

	success, err := h.svc.VerifyMfaCode(c.Context(), userIDStr, req.Code)
	if err != nil || !success {
		parsedUserID, errParse := uuid.Parse(userIDStr)
		backupSuccess := false
		if errParse == nil {
			backupSuccess, _ = h.svc.VerifyBackupCode(c.Context(), parsedUserID, req.Code)
		}

		if !backupSuccess {
			h.auditLog(c, "MFA_LOGIN_FAILED_WRONG_CODE", "", userIDStr, "")
			return h.sendError(c, fiber.StatusUnauthorized, "Incorrect verification code or backup code")
		}
		h.auditLog(c, "MFA_LOGIN_SUCCESS_VIA_BACKUP_CODE", "", userIDStr, "")
	}

	var user auth.User
	if err := config.DB.Where("id = ?", userIDStr).First(&user).Error; err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "User not found")
	}

	refreshToken, sessionID, err := h.svc.CreateRefreshToken(c.Context(), user.ID, nil, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate refresh token")
	}

	finalToken, err := h.svc.GenerateToken(c.Context(), &user, "", sessionID)
	if err != nil {
		config.DB.Where("id = ?", sessionID).Delete(&auth.RefreshToken{})
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to generate token")
	}

	cookieDuration := 24 * time.Hour
	if req.RememberMe {
		cookieDuration = 7 * 24 * time.Hour
	}

	cookieToken, errCookie := h.svc.GenerateTokenWithDuration(c.Context(), &user, "", sessionID, cookieDuration)
	if errCookie != nil {
		cookieToken = finalToken
	}

	c.Cookie(&fiber.Cookie{
		Name:     "jwt",
		Value:    cookieToken,
		Expires:  time.Now().Add(cookieDuration),
		HTTPOnly: true,
		Secure:   false,
		SameSite: "Lax",
	})

	h.auditLog(c, "MFA_LOGIN_SUCCESS", user.Email, user.ID.String(), "")

	return h.sendSuccess(c, fiber.StatusOK, "Login successful", fiber.Map{
		"access_token":  finalToken,
		"refresh_token": refreshToken,
	})
}

// --- Active Session Management Endpoints ---

func (h *HttpHandler) GetSessions(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}

	userID, _ := uuid.Parse(userIDStr)
	sessions, err := h.svc.GetUserSessions(c.Context(), userID)
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to retrieve sessions")
	}

	type SessionDTO struct {
		ID        string `json:"id"`
		IpAddress string `json:"ip_address"`
		UserAgent string `json:"user_agent"`
		ExpiresAt string `json:"expires_at"`
		CreatedAt string `json:"created_at"`
		AppName   string `json:"app_name"`
	}

	var dtos []SessionDTO
	for _, s := range sessions {
		appName := "IdP Dashboard Portal"
		if s.ClientID != nil && s.Client.ClientName != "" {
			appName = s.Client.ClientName
		}
		dtos = append(dtos, SessionDTO{
			ID:        s.ID.String(),
			IpAddress: s.IpAddress,
			UserAgent: s.UserAgent,
			ExpiresAt: s.ExpiresAt.Format("2006-01-02 15:04:05"),
			CreatedAt: s.CreatedAt.Format("2006-01-02 15:04:05"),
			AppName:   appName,
		})
	}

	return h.sendSuccess(c, fiber.StatusOK, "Active sessions retrieved successfully", dtos)
}

func (h *HttpHandler) RevokeSession(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}
	userID, _ := uuid.Parse(userIDStr)

	sessionIDStr := c.Params("id")
	sessionID, err := uuid.Parse(sessionIDStr)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid session ID")
	}

	if err := h.svc.RevokeSession(c.Context(), userID, sessionID); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Failed to revoke session")
	}

	h.auditLog(c, "REVOKE_SESSION_SUCCESS", "", userIDStr, fmt.Sprintf("SessionID: %s", sessionIDStr))
	return h.sendSuccess(c, fiber.StatusOK, "Session successfully revoked", nil)
}

func (h *HttpHandler) RevokeAllOtherSessions(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}
	userID, _ := uuid.Parse(userIDStr)

	sidStr := h.getLocalString(c, "sid")
	var currentSessionID *uuid.UUID
	if sidStr != "" {
		if parsed, err := uuid.Parse(sidStr); err == nil {
			currentSessionID = &parsed
		}
	}

	if err := h.svc.RevokeAllOtherSessions(c.Context(), userID, currentSessionID); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Failed to revoke other sessions")
	}

	h.auditLog(c, "REVOKE_ALL_OTHER_SESSIONS_SUCCESS", "", userIDStr, "")
	return h.sendSuccess(c, fiber.StatusOK, "All other sessions successfully revoked", nil)
}

func (h *HttpHandler) Refresh(c fiber.Ctx) error {
	type RefreshRequest struct {
		RefreshToken string `json:"refresh_token"`
	}
	var req RefreshRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.RefreshToken == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Refresh token is required")
	}

	accessToken, newRefreshToken, err := h.svc.RefreshAccessToken(c.Context(), req.RefreshToken, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return h.sendError(c, fiber.StatusUnauthorized, "Invalid or expired refresh token")
	}

	return h.sendSuccess(c, fiber.StatusOK, "Token refreshed successfully", fiber.Map{
		"access_token":  accessToken,
		"refresh_token": newRefreshToken,
	})
}

// --- Notifications Endpoints ---

func (h *HttpHandler) GetNotifications(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}
	userID, _ := uuid.Parse(userIDStr)

	var notifications []auth.Notification
	if err := config.DB.Where("user_id = ?", userID).Order("created_at DESC").Limit(25).Find(&notifications).Error; err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to retrieve notifications")
	}

	return h.sendSuccess(c, fiber.StatusOK, "Notifications retrieved successfully", notifications)
}

func (h *HttpHandler) CreateNotification(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}
	userID, _ := uuid.Parse(userIDStr)

	var req CreateNotificationRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.Text == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Notification text is required")
	}

	notification := auth.Notification{
		UserID: userID,
		Text:   req.Text,
		Unread: true,
	}

	if err := config.DB.Create(&notification).Error; err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to create notification")
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"success": true,
		"message": "Notification created successfully",
		"data":    notification,
	})
}

func (h *HttpHandler) MarkAllNotificationsRead(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	if userIDStr == "" {
		return h.sendError(c, fiber.StatusUnauthorized, "Unauthorized")
	}
	userID, _ := uuid.Parse(userIDStr)

	err := config.DB.Model(&auth.Notification{}).Where("user_id = ? AND unread = ?", userID, true).Update("unread", false).Error
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, "Failed to update notifications")
	}

	return h.sendSuccess(c, fiber.StatusOK, "All notifications marked as read", nil)
}

// --- Client Applications Registry Endpoints ---

func (h *HttpHandler) GetClients(c fiber.Ctx) error {
	userIDStr := h.getLocalString(c, "user_id")
	rolesLocal := c.Locals("roles")
	isAdmin := false

	if rolesSlice, ok := rolesLocal.([]interface{}); ok {
		for _, r := range rolesSlice {
			if r == "admin" {
				isAdmin = true
				break
			}
		}
	} else if rolesStringSlice, ok := rolesLocal.([]string); ok {
		for _, r := range rolesStringSlice {
			if r == "admin" {
				isAdmin = true
				break
			}
		}
	}

	var dtos []auth.ClientDTO
	var err error
	if isAdmin {
		dtos, err = h.svc.GetClients(c.Context(), "")
	} else {
		dtos, err = h.svc.GetClients(c.Context(), userIDStr)
	}

	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, err.Error())
	}
	return h.sendSuccess(c, fiber.StatusOK, "Clients retrieved successfully", dtos)
}

func (h *HttpHandler) CreateClient(c fiber.Ctx) error {
	var req CreateClientRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	if req.ClientName == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Client name is required")
	}

	creatorUserIDStr := h.getLocalString(c, "user_id")
	var ownerID *uuid.UUID
	if creatorUserIDStr != "" {
		uid, err := uuid.Parse(creatorUserIDStr)
		if err == nil {
			ownerID = &uid
		}
	}

	client, rawSecret, err := h.svc.CreateClient(c.Context(), req.ClientName, "", req.IsPkceRequired, req.RedirectURLs, ownerID)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "CREATE_OIDC_CLIENT", "", creatorUserIDStr, fmt.Sprintf("ClientID: %s, AppClientID: %s", client.ID.String(), client.AppClientID))

	return h.sendSuccess(c, fiber.StatusCreated, "Client created successfully", fiber.Map{
		"client":        client,
		"client_secret": rawSecret,
	})
}

func (h *HttpHandler) DeleteClient(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Client UUID is required")
	}

	userIDStr := h.getLocalString(c, "user_id")
	rolesLocal := c.Locals("roles")
	isAdmin := false
	if rolesStringSlice, ok := rolesLocal.([]string); ok {
		for _, r := range rolesStringSlice {
			if r == "admin" {
				isAdmin = true
				break
			}
		}
	}

	if !isAdmin {
		isOwner, err := h.svc.IsClientOwner(c.Context(), id, userIDStr)
		if err != nil || !isOwner {
			return h.sendError(c, fiber.StatusForbidden, "You do not have permission to delete this client")
		}
	}

	if err := h.svc.DeleteClient(c.Context(), id); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "DELETE_OIDC_CLIENT", "", userIDStr, fmt.Sprintf("ClientID: %s", id))

	return h.sendSuccess(c, fiber.StatusOK, "Client deleted successfully", nil)
}

func (h *HttpHandler) UpdateClient(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Client UUID is required")
	}

	var req UpdateClientRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	userIDStr := h.getLocalString(c, "user_id")
	rolesLocal := c.Locals("roles")
	isAdmin := false
	if rolesStringSlice, ok := rolesLocal.([]string); ok {
		for _, r := range rolesStringSlice {
			if r == "admin" {
				isAdmin = true
				break
			}
		}
	}

	if !isAdmin {
		isOwner, err := h.svc.IsClientOwner(c.Context(), id, userIDStr)
		if err != nil || !isOwner {
			return h.sendError(c, fiber.StatusForbidden, "You do not have permission to modify this client")
		}
	}

	if err := h.svc.UpdateClient(c.Context(), id, req.ClientName, req.IsPkceRequired, req.RedirectURLs); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "UPDATE_OIDC_CLIENT", "", userIDStr, fmt.Sprintf("ClientID: %s", id))

	return h.sendSuccess(c, fiber.StatusOK, "Client updated successfully", nil)
}

func (h *HttpHandler) RegenerateClientSecret(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Client UUID is required")
	}

	userIDStr := h.getLocalString(c, "user_id")
	rolesLocal := c.Locals("roles")
	isAdmin := false
	if rolesStringSlice, ok := rolesLocal.([]string); ok {
		for _, r := range rolesStringSlice {
			if r == "admin" {
				isAdmin = true
				break
			}
		}
	}

	rawSecret, err := h.svc.RegenerateClientSecret(c.Context(), id, userIDStr, isAdmin)
	if err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "REGENERATE_OIDC_CLIENT_SECRET", "", userIDStr, fmt.Sprintf("ClientID: %s", id))

	return h.sendSuccess(c, fiber.StatusOK, "Client secret regenerated successfully", fiber.Map{
		"client_secret": rawSecret,
	})
}

// --- Admin Governance Endpoints ---

func (h *HttpHandler) GetUsers(c fiber.Ctx) error {
	dtos, err := h.svc.GetUsers(c.Context())
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, err.Error())
	}
	return h.sendSuccess(c, fiber.StatusOK, "Users retrieved successfully", dtos)
}

func (h *HttpHandler) UpdateUserRole(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "User ID is required")
	}

	var req UpdateUserRoleRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	adminUserID := h.getLocalString(c, "user_id")
	if adminUserID == id && req.RoleName == "admin" && !req.Assign {
		return h.sendError(c, fiber.StatusBadRequest, "You cannot revoke your own admin role")
	}

	if err := h.svc.UpdateUserRole(c.Context(), id, req.RoleName, req.Assign); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "UPDATE_USER_ROLE", "", adminUserID, fmt.Sprintf("TargetUserID: %s, Role: %s, Assigned: %t", id, req.RoleName, req.Assign))
	return h.sendSuccess(c, fiber.StatusOK, "User role updated successfully", nil)
}

func (h *HttpHandler) UpdateUserStatus(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "User ID is required")
	}

	var req UpdateUserStatusRequest
	if err := c.Bind().JSON(&req); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid request payload")
	}

	allowed := map[string]bool{"active": true, "suspended": true, "banned": true}
	if !allowed[req.Status] {
		return h.sendError(c, fiber.StatusBadRequest, "Invalid status values")
	}

	adminUserID := h.getLocalString(c, "user_id")
	if adminUserID == id && req.Status != "active" {
		return h.sendError(c, fiber.StatusBadRequest, "You cannot suspend or ban your own account")
	}

	if err := h.svc.UpdateUserStatus(c.Context(), id, req.Status); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "UPDATE_USER_STATUS", "", adminUserID, fmt.Sprintf("TargetUserID: %s, Status: %s", id, req.Status))
	return h.sendSuccess(c, fiber.StatusOK, "User status updated successfully", nil)
}

func (h *HttpHandler) DeleteUser(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "User ID is required")
	}

	adminUserID := h.getLocalString(c, "user_id")
	if adminUserID == id {
		return h.sendError(c, fiber.StatusBadRequest, "You cannot delete your own admin account")
	}

	if err := h.svc.DeleteUser(c.Context(), id); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "DELETE_USER", "", adminUserID, fmt.Sprintf("TargetUserID: %s", id))
	return h.sendSuccess(c, fiber.StatusOK, "User account deleted successfully", nil)
}

func (h *HttpHandler) UnlockUser(c fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return h.sendError(c, fiber.StatusBadRequest, "User ID is required")
	}

	adminUserID := h.getLocalString(c, "user_id")
	if err := h.svc.UnlockUser(c.Context(), id); err != nil {
		return h.sendError(c, fiber.StatusBadRequest, err.Error())
	}

	h.auditLog(c, "UNLOCK_USER_SUCCESS", "", adminUserID, fmt.Sprintf("TargetUserID: %s", id))
	return h.sendSuccess(c, fiber.StatusOK, "User account successfully unlocked", nil)
}

func strToInt(s string, fallback int) int {
	if v, err := strconv.Atoi(s); err == nil {
		return v
	}
	return fallback
}

func (h *HttpHandler) GetAuditLogs(c fiber.Ctx) error {
	pageStr := c.Query("page", "1")
	limitStr := c.Query("limit", "20")
	actionFilter := c.Query("action", "")
	searchQuery := c.Query("search", "")

	page := strToInt(pageStr, 1)
	limit := strToInt(limitStr, 20)

	response, err := h.svc.GetAuditLogs(c.Context(), page, limit, actionFilter, searchQuery)
	if err != nil {
		return h.sendError(c, fiber.StatusInternalServerError, err.Error())
	}

	return h.sendSuccess(c, fiber.StatusOK, "Audit logs retrieved successfully", response)
}

func (h *HttpHandler) GetClientInfo(c fiber.Ctx) error {
	clientID := c.Query("client_id")
	if clientID == "" {
		return h.sendError(c, fiber.StatusBadRequest, "Missing client_id")
	}

	client, err := h.svc.GetClientByAppID(c.Context(), clientID)
	if err != nil {
		return h.sendError(c, fiber.StatusNotFound, err.Error())
	}

	return c.JSON(fiber.Map{
		"success":     true,
		"client_name": client.ClientName,
	})
}
