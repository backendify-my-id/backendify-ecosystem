package main

import (
	"context"
	"log"
	"os"

	"backendify-ecosystem/services/music-backend/internal/db"
	"backendify-ecosystem/services/music-backend/internal/gc"
	"backendify-ecosystem/services/music-backend/internal/handlers"
	"backendify-ecosystem/services/music-backend/internal/middleware"
	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/cors"
	"github.com/joho/godotenv"
)

func main() {
	// Membaca konfigurasi .env (Sesuai Aturan Kode Go 3)
	_ = godotenv.Load()

	// Inisialisasi Database
	if err := db.InitDB(); err != nil {
		log.Fatalf("Fatal: Database initialization failed: %v", err)
	}

	app := fiber.New()

	// Middleware CORS
	app.Use(cors.New(cors.Config{
		AllowOrigins:     []string{"http://localhost:7503", "http://localhost:7500", "http://localhost:7501"},
		AllowHeaders:     []string{"Origin", "Content-Type", "Accept", "Authorization", "X-Consumer-ID", "X-Consumer-Role", "X-Consumer-Tier", "X-Consumer-Scopes"},
		AllowCredentials: true,
	}))

	// API Group
	api := app.Group("/api/music")
	api.Use(middleware.AuthRequired())

	// 1. Client Routes
	api.Get("/songs", handlers.GetSongs)
	api.Get("/songs/:id", handlers.GetSongDetails)
	api.Get("/search", handlers.SearchSongs)

	api.Get("/playlists", handlers.GetPlaylists)
	api.Post("/playlists", handlers.CreatePlaylist)
	api.Post("/playlists/:id/songs", handlers.AddSongToPlaylist)
	api.Delete("/playlists/:id/songs/:song_id", handlers.RemoveSongFromPlaylist)

	api.Get("/library/liked", handlers.GetLikedSongs)
	api.Post("/library/liked/:song_id", handlers.LikeSong)
	api.Delete("/library/liked/:song_id", handlers.UnlikeSong)

	api.Get("/history", handlers.GetRecentlyPlayed)
	api.Post("/history/:song_id", handlers.AddToRecentlyPlayed)
	api.Get("/recommendations", handlers.GetRecommendations)
	api.Post("/analytics/:song_id", handlers.UpdateSongAnalytics)

	// 2. Admin CRUD & Moderation Routes (Sesuai Aturan 4)
	admin := api.Group("/admin")
	admin.Use(middleware.AdminOnly())

	admin.Post("/artists", handlers.CreateArtist)
	admin.Get("/artists", handlers.GetArtists)
	
	admin.Post("/albums", handlers.CreateAlbum)
	admin.Get("/albums", handlers.GetAlbums)

	admin.Post("/songs", handlers.CreateSong)
	admin.Put("/songs/:id", handlers.UpdateSong)
	admin.Delete("/songs/:id", handlers.DeleteSong)
	admin.Post("/songs/:id/restore", handlers.RestoreSong)
	admin.Post("/songs/:id/takedown", handlers.TakedownSong)

	admin.Put("/songs/:id/lyrics", handlers.SyncLyrics)
	admin.Get("/analytics/:song_id", handlers.GetSongAnalytics)

	// Jalankan Garbage Collector di background
	go gc.StartGarbageCollector(context.Background())

	port := os.Getenv("APP_PORT")
	if port == "" {
		port = "8602"
	}

	log.Printf("Music Streaming Backend listening on port %s...", port)
	log.Fatal(app.Listen(":" + port))
}
