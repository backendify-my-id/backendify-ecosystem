package config

import (
	"fmt"
	"log"
	"os"

	"backendify-ecosystem/services/identity-provider/internal/auth"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

func ConnectDatabase() {
	dbHost := os.Getenv("DB_HOST")
	dbUser := os.Getenv("DB_USER")
	dbPassword := os.Getenv("DB_PASSWORD")
	dbName := os.Getenv("DB_NAME")
	dbPort := os.Getenv("DB_PORT")

	// Attempt to create database if not exists
	defaultDsn := fmt.Sprintf("host=%s user=%s password=%s dbname=postgres port=%s sslmode=disable TimeZone=Asia/Jakarta",
		dbHost, dbUser, dbPassword, dbPort)
	if tempDb, err := gorm.Open(postgres.Open(defaultDsn), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	}); err == nil {
		var exists bool
		tempDb.Raw("SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = ?)", dbName).Scan(&exists)
		if !exists {
			log.Printf("Database %s does not exist, creating it...", dbName)
			if err := tempDb.Exec(fmt.Sprintf("CREATE DATABASE %s", dbName)).Error; err != nil {
				log.Printf("Failed to create database %s: %v", dbName, err)
			} else {
				log.Printf("Database %s created successfully.", dbName)
			}
		}
		if sqlDb, err := tempDb.DB(); err == nil {
			_ = sqlDb.Close()
		}
	}

	dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=disable TimeZone=Asia/Jakarta",
		dbHost,
		dbUser,
		dbPassword,
		dbName,
		dbPort,
	)

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	})
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		log.Fatalf("Failed to get database instance: %v", err)
	}

	// Limit connections as per standard specs
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(20)

	// Auto Migrate the models
	err = db.AutoMigrate(
		&auth.User{},
		&auth.Profile{},
		&auth.Role{},
		&auth.UserRole{},
		&auth.Client{},
		&auth.ClientRedirectUrl{},
		&auth.Scope{},
		&auth.ClientScope{},
		&auth.AuthorizationCode{},
		&auth.RefreshToken{},
		&auth.UserAuthorization{},
		&auth.MfaBackupCode{},
		&auth.Notification{},
		&auth.LoginHistory{},
		&auth.AuditEvent{},
	)
	if err != nil {
		log.Fatalf("Failed to migrate database: %v", err)
	}

	DB = db
	fmt.Println("Connected to Database and migrated successfully.")

	// Seed default client data
	SeedData(db)
}

func SeedData(db *gorm.DB) {
	// Seed Roles
	roles := []string{"admin", "user", "idp_support", "developer"}
	for _, roleName := range roles {
		var count int64
		db.Model(&auth.Role{}).Where("role_name = ?", roleName).Count(&count)
		if count == 0 {
			db.Create(&auth.Role{RoleName: roleName})
			log.Printf("Seeded role: %s", roleName)
		}
	}

	// Seed Scopes
	scopes := []struct {
		Name string
		Desc string
	}{
		{"openid", "Required for OpenID Connect"},
		{"profile", "Access to profile info"},
		{"email", "Access to email address"},
		{"roles", "Access to user roles/groups"},
	}
	for _, s := range scopes {
		var count int64
		db.Model(&auth.Scope{}).Where("scope_name = ?", s.Name).Count(&count)
		if count == 0 {
			db.Create(&auth.Scope{ScopeName: s.Name, Description: s.Desc})
			log.Printf("Seeded scope: %s", s.Name)
		}
	}

	// Seed Default Admin User
	var adminCount int64
	db.Model(&auth.User{}).Where("email = ?", "admin@backendify.com").Count(&adminCount)
	if adminCount == 0 {
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte("password123"), bcrypt.DefaultCost)
		if err != nil {
			log.Printf("Failed to hash admin password: %v", err)
			return
		}

		adminUser := auth.User{
			Email:           "admin@backendify.com",
			PasswordHash:    string(hashedPassword),
			Status:          "active",
			IsEmailVerified: true,
			MfaEnabled:      false,
		}

		if err := db.Create(&adminUser).Error; err != nil {
			log.Printf("Failed to seed admin user: %v", err)
			return
		}

		// Add Admin Profile
		adminProfile := auth.Profile{
			UserID:   adminUser.ID,
			FullName: "System Administrator",
		}
		db.Create(&adminProfile)

		// Find role ID for "admin"
		var adminRole auth.Role
		if err := db.Where("role_name = ?", "admin").First(&adminRole).Error; err == nil {
			userRole := auth.UserRole{
				UserID: adminUser.ID,
				RoleID: adminRole.ID,
			}
			db.Create(&userRole)
			log.Println("Seeded admin user and mapped to admin role successfully.")
		}
	}
}
