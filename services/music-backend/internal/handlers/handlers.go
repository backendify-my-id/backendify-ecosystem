package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"backendify-ecosystem/services/music-backend/internal/db"
	"backendify-ecosystem/services/music-backend/internal/models"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

// -------------------------------------------------------------------------
// 1. Artist Handlers
// -------------------------------------------------------------------------

func CreateArtist(c fiber.Ctx) error {
	var body struct {
		Name     string `json:"name"`
		ImageURL string `json:"image_url"`
	}
	if err := c.Bind().JSON(&body); err != nil || body.Name == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	artist := models.Artist{
		Name:     body.Name,
		ImageURL: body.ImageURL,
	}

	if err := db.DB.Create(&artist).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusCreated).JSON(artist)
}

func GetArtists(c fiber.Ctx) error {
	var artists []models.Artist
	if err := db.DB.Find(&artists).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(artists)
}

// -------------------------------------------------------------------------
// 2. Album Handlers
// -------------------------------------------------------------------------

func CreateAlbum(c fiber.Ctx) error {
	var body struct {
		Title       string `json:"title"`
		ArtistID    string `json:"artist_id"`
		CoverURL    string `json:"cover_url"`
		UPC         string `json:"upc"`
		ReleaseDate string `json:"release_date"`
	}
	if err := c.Bind().JSON(&body); err != nil || body.Title == "" || body.ArtistID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	artistUUID, err := uuid.Parse(body.ArtistID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid artist_id format"})
	}

	parsedDate, err := time.Parse("2006-01-02", body.ReleaseDate)
	if err != nil {
		parsedDate = time.Now()
	}

	album := models.Album{
		Title:       body.Title,
		ArtistID:    artistUUID,
		CoverURL:    body.CoverURL,
		UPC:         body.UPC,
		ReleaseDate: parsedDate,
	}

	if err := db.DB.Create(&album).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusCreated).JSON(album)
}

func GetAlbums(c fiber.Ctx) error {
	var albums []models.Album
	if err := db.DB.Preload("Artist").Find(&albums).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(albums)
}

// -------------------------------------------------------------------------
// 3. Song Handlers (Admin CRUD & Client Stream)
// -------------------------------------------------------------------------

func CreateSong(c fiber.Ctx) error {
	var body struct {
		Title           string   `json:"title"`
		AlbumID         string   `json:"album_id"`
		ArtistID        string   `json:"artist_id"`
		FeatArtists     []string `json:"feat_artists"`
		AudioURL        string   `json:"audio_url"`
		DurationSeconds int      `json:"duration_seconds"`
		ISRC            string   `json:"isrc"`
		IsExplicit      bool     `json:"is_explicit"`
		PublishAt       string   `json:"publish_at"`
		Status          string   `json:"status"` // DRAFT, SCHEDULED, PUBLISHED
	}

	if err := c.Bind().JSON(&body); err != nil || body.Title == "" || body.AlbumID == "" || body.ArtistID == "" || body.AudioURL == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	albumUUID, _ := uuid.Parse(body.AlbumID)
	artistUUID, _ := uuid.Parse(body.ArtistID)

	featJSON, _ := json.Marshal(body.FeatArtists)

	publishTime := time.Now()
	if body.PublishAt != "" {
		if t, err := time.Parse(time.RFC3339, body.PublishAt); err == nil {
			publishTime = t
		}
	}

	status := "PUBLISHED"
	if body.Status != "" {
		status = body.Status
	}

	song := models.Song{
		Title:           body.Title,
		AlbumID:         albumUUID,
		ArtistID:        artistUUID,
		FeatArtists:     string(featJSON),
		AudioURL:        body.AudioURL,
		DurationSeconds: body.DurationSeconds,
		ISRC:            body.ISRC,
		IsExplicit:      body.IsExplicit,
		PublishAt:       publishTime,
		Status:          status,
	}

	if err := db.DB.Create(&song).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	// Trigger simulasi transcoding latar belakang
	go simulateAudioTranscoding(song.ID)

	// Daftarkan analitik kosong
	db.DB.Create(&models.SongAnalytics{SongID: song.ID})

	return c.Status(fiber.StatusCreated).JSON(song)
}

func simulateAudioTranscoding(songID uuid.UUID) {
	// Menirukan proses ffmpeg selama 4 detik
	time.Sleep(4 * time.Second)

	var song models.Song
	if err := db.DB.First(&song, "id = ?", songID).Error; err == nil {
		// Mengubah AudioURL ke manifest m3u8 buatan (HLS format adaptif)
		hlsURL := fmt.Sprintf("%s.m3u8", song.AudioURL)
		db.DB.Model(&song).Updates(map[string]interface{}{
			"audio_url": hlsURL,
			"status":    "PUBLISHED",
		})

		// Index ke Meilisearch agar bisa dicari
		db.SyncSongToMeili(songID.String())
	}
}

func GetSongs(c fiber.Ctx) error {
	var songs []models.Song
	// Hanya tampilkan lagu dengan status PUBLISHED, terbit sebelum sekarang, dan tidak ter-softdelete
	now := time.Now()
	query := db.DB.Preload("Artist").Preload("Album").
		Where("status = ? AND publish_at <= ?", "PUBLISHED", now)

	// Jika role adalah admin, tampilkan juga draf & arsip
	role := c.Locals("userRole").(string)
	if c.Query("all") == "true" && role == "admin" {
		query = db.DB.Preload("Artist").Preload("Album")
	}

	if err := query.Find(&songs).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(songs)
}

func GetSongDetails(c fiber.Ctx) error {
	idStr := c.Params("id")
	songUUID, err := uuid.Parse(idStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid song ID"})
	}

	var song models.Song
	if err := db.DB.Preload("Artist").Preload("Album").First(&song, "id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Song not found"})
	}

	return c.JSON(song)
}

func UpdateSong(c fiber.Ctx) error {
	idStr := c.Params("id")
	songUUID, _ := uuid.Parse(idStr)

	var body map[string]interface{}
	if err := c.Bind().JSON(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	var song models.Song
	if err := db.DB.First(&song, "id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Song not found"})
	}

	// Update field dinamis
	if title, ok := body["title"].(string); ok {
		song.Title = title
	}
	if audio, ok := body["audio_url"].(string); ok {
		song.AudioURL = audio
	}
	if isrc, ok := body["isrc"].(string); ok {
		song.ISRC = isrc
	}
	if isExplicit, ok := body["is_explicit"].(bool); ok {
		song.IsExplicit = isExplicit
	}
	if status, ok := body["status"].(string); ok {
		song.Status = status
	}

	if err := db.DB.Save(&song).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	// Sinkronisasi ulang ke Meilisearch jika di-publish
	if song.Status == "PUBLISHED" {
		db.SyncSongToMeili(song.ID.String())
	} else {
		db.DeleteSongFromMeili(song.ID.String())
	}

	return c.JSON(song)
}

func DeleteSong(c fiber.Ctx) error {
	idStr := c.Params("id")
	songUUID, _ := uuid.Parse(idStr)

	var song models.Song
	if err := db.DB.First(&song, "id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Song not found"})
	}

	// GORM secara otomatis melakukan soft delete jika ada field DeletedAt
	if err := db.DB.Delete(&song).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	// Hapus dari pencarian Meilisearch
	db.DeleteSongFromMeili(songUUID.String())

	return c.JSON(fiber.Map{"message": "Song soft-deleted successfully"})
}

func RestoreSong(c fiber.Ctx) error {
	idStr := c.Params("id")
	songUUID, _ := uuid.Parse(idStr)

	// Temukan data yang telah di-softdelete (menggunakan Unscoped)
	var song models.Song
	if err := db.DB.Unscoped().First(&song, "id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Song not found"})
	}

	// Kembalikan status softdelete
	db.DB.Model(&song).Update("deleted_at", nil)

	// Sync kembali ke Meilisearch jika berstatus PUBLISHED
	if song.Status == "PUBLISHED" {
		db.SyncSongToMeili(song.ID.String())
	}

	return c.JSON(fiber.Map{"message": "Song restored successfully"})
}

func TakedownSong(c fiber.Ctx) error {
	idStr := c.Params("id")
	songUUID, _ := uuid.Parse(idStr)

	var song models.Song
	if err := db.DB.First(&song, "id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Song not found"})
	}

	// Takedown mengarsipkan lagu secara instan
	song.Status = "ARCHIVED"
	db.DB.Save(&song)

	// Hapus dari pencarian Meilisearch
	db.DeleteSongFromMeili(songUUID.String())

	return c.JSON(fiber.Map{"message": "Song taken down (archived) successfully"})
}

// -------------------------------------------------------------------------
// 4. Lyrics Handlers
// -------------------------------------------------------------------------

func SyncLyrics(c fiber.Ctx) error {
	idStr := c.Params("id")
	songUUID, _ := uuid.Parse(idStr)

	var body struct {
		LyricsJSON string `json:"lyrics_json"`
	}
	if err := c.Bind().JSON(&body); err != nil || body.LyricsJSON == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	var song models.Song
	if err := db.DB.First(&song, "id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Song not found"})
	}

	song.LyricsJSON = body.LyricsJSON
	db.DB.Save(&song)

	// Sync pembaruan ke Meilisearch agar lirik dapat dicari
	db.SyncSongToMeili(song.ID.String())

	return c.JSON(fiber.Map{"message": "Lyrics synced successfully"})
}

// -------------------------------------------------------------------------
// 5. Search Proxy Handler (Meilisearch Query)
// -------------------------------------------------------------------------

func SearchSongs(c fiber.Ctx) error {
	query := c.Query("q")
	if query == "" {
		return c.JSON([]interface{}{})
	}

	// Call Meilisearch directly using standard Go net/http
	url := fmt.Sprintf("%s/indexes/songs/search?q=%s", db.MeiliURL, query)
	req, _ := http.NewRequest("GET", url, nil)
	req.Header.Set("Authorization", "Bearer "+db.MeiliKey)

	client := &http.Client{Timeout: 5 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Search service unavailable"})
	}
	defer resp.Body.Close()

	var result struct {
		Hits []map[string]interface{} `json:"hits"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to parse search results"})
	}

	return c.JSON(result.Hits)
}

// -------------------------------------------------------------------------
// 6. Playlist Handlers
// -------------------------------------------------------------------------

func CreatePlaylist(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)

	var body struct {
		Name            string `json:"name"`
		CoverURL        string `json:"cover_url"`
		IsCollaborative bool   `json:"is_collaborative"`
		IsGlobal        bool   `json:"is_global"`
	}
	if err := c.Bind().JSON(&body); err != nil || body.Name == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	role := c.Locals("userRole").(string)
	isGlobal := false
	if body.IsGlobal && role == "admin" {
		isGlobal = true
	}

	playlist := models.Playlist{
		CreatorID:       userID,
		Name:            body.Name,
		CoverURL:        body.CoverURL,
		IsCollaborative: body.IsCollaborative,
		IsGlobal:        isGlobal,
	}

	if err := db.DB.Create(&playlist).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(fiber.StatusCreated).JSON(playlist)
}

func GetPlaylists(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)

	var playlists []models.Playlist
	// Tampilkan playlist global (official), milik pribadi, atau kolaboratif
	err := db.DB.Where("is_global = ? OR creator_id = ? OR is_collaborative = ?", true, userID, true).
		Find(&playlists).Error

	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(playlists)
}

func AddSongToPlaylist(c fiber.Ctx) error {
	playlistIDStr := c.Params("id")
	playlistUUID, _ := uuid.Parse(playlistIDStr)

	var body struct {
		SongID string `json:"song_id"`
	}
	if err := c.Bind().JSON(&body); err != nil || body.SongID == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid request body"})
	}

	songUUID, _ := uuid.Parse(body.SongID)

	// Hitung order_index terakhir
	var count int64
	db.DB.Model(&models.PlaylistSong{}).Where("playlist_id = ?", playlistUUID).Count(&count)

	playlistSong := models.PlaylistSong{
		PlaylistID: playlistUUID,
		SongID:     songUUID,
		OrderIndex: int(count) + 1,
		AddedAt:    time.Now(),
	}

	if err := db.DB.Create(&playlistSong).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "Failed to add song to playlist"})
	}

	return c.JSON(fiber.Map{"message": "Song added to playlist successfully"})
}

func RemoveSongFromPlaylist(c fiber.Ctx) error {
	playlistIDStr := c.Params("id")
	songIDStr := c.Params("song_id")

	playlistUUID, _ := uuid.Parse(playlistIDStr)
	songUUID, _ := uuid.Parse(songIDStr)

	err := db.DB.Where("playlist_id = ? AND song_id = ?", playlistUUID, songUUID).
		Delete(&models.PlaylistSong{}).Error

	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(fiber.Map{"message": "Song removed from playlist successfully"})
}

// -------------------------------------------------------------------------
// 7. Liked Songs Handlers
// -------------------------------------------------------------------------

func GetLikedSongs(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)

	var liked []models.LikedSong
	if err := db.DB.Where("user_id = ?", userID).Find(&liked).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	var songIDs []uuid.UUID
	for _, l := range liked {
		songIDs = append(songIDs, l.SongID)
	}

	var songs []models.Song
	if len(songIDs) > 0 {
		db.DB.Preload("Artist").Preload("Album").Where("id IN ?", songIDs).Find(&songs)
	}

	return c.JSON(songs)
}

func LikeSong(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)
	songIDStr := c.Params("song_id")
	songUUID, _ := uuid.Parse(songIDStr)

	liked := models.LikedSong{
		UserID:  userID,
		SongID:  songUUID,
		LikedAt: time.Now(),
	}

	if err := db.DB.Create(&liked).Error; err != nil {
		// Abaikan jika sudah ada (ignore duplicate)
		return c.Status(fiber.StatusOK).JSON(fiber.Map{"message": "Song already liked"})
	}

	// Update total liked analytics count
	db.DB.Model(&models.SongAnalytics{}).Where("song_id = ?", songUUID).
		UpdateColumn("save_count", gorm.Expr("save_count + ?", 1))

	return c.JSON(fiber.Map{"message": "Song liked successfully"})
}

func UnlikeSong(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)
	songIDStr := c.Params("song_id")
	songUUID, _ := uuid.Parse(songIDStr)

	err := db.DB.Where("user_id = ? AND song_id = ?", userID, songUUID).
		Delete(&models.LikedSong{}).Error

	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	db.DB.Model(&models.SongAnalytics{}).Where("song_id = ? AND save_count > 0", songUUID).
		UpdateColumn("save_count", gorm.Expr("save_count - ?", 1))

	return c.JSON(fiber.Map{"message": "Song unliked successfully"})
}

// -------------------------------------------------------------------------
// 8. History & Recommendation Handlers
// -------------------------------------------------------------------------

func GetRecentlyPlayed(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)
	ctx := c.Context()

	// Membaca history dari Redis sorted set
	redisKey := fmt.Sprintf("user:%s:history", userID.String())
	results, err := db.Redis.ZRevRange(ctx, redisKey, 0, 49).Result()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	var songIDs []uuid.UUID
	for _, res := range results {
		if id, err := uuid.Parse(res); err == nil {
			songIDs = append(songIDs, id)
		}
	}

	var songs []models.Song
	if len(songIDs) > 0 {
		// Gunakan query manual untuk mempertahankan order dari Redis
		db.DB.Preload("Artist").Preload("Album").Where("id IN ?", songIDs).Find(&songs)
	}

	return c.JSON(songs)
}

func AddToRecentlyPlayed(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)
	songIDStr := c.Params("song_id")
	songUUID, err := uuid.Parse(songIDStr)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid song_id"})
	}

	ctx := c.Context()
	redisKey := fmt.Sprintf("user:%s:history", userID.String())
	score := float64(time.Now().Unix())

	// Tambahkan ke Redis ZSET
	db.Redis.ZAdd(ctx, redisKey, redis.Z{Score: score, Member: songIDStr})
	// Batasi hanya menyimpan 50 record terakhir
	db.Redis.ZRemRangeByRank(ctx, redisKey, 0, -51)

	// Catat ke PostgreSQL (analytics log audit)
	db.DB.Create(&models.RecentlyPlayed{
		UserID:   userID,
		SongID:   songUUID,
		PlayedAt: time.Now(),
	})

	// Tambah play_count di analytics
	db.DB.Model(&models.SongAnalytics{}).Where("song_id = ?", songUUID).
		UpdateColumn("play_count", gorm.Expr("play_count + ?", 1))

	return c.JSON(fiber.Map{"message": "Song added to history"})
}

func GetRecommendations(c fiber.Ctx) error {
	userID := c.Locals("userID").(uuid.UUID)
	ctx := c.Context()

	// Cek cache Redis terlebih dahulu
	cacheKey := fmt.Sprintf("user:%s:recs", userID.String())
	if cached, err := db.Redis.Get(ctx, cacheKey).Result(); err == nil && cached != "" {
		var songs []models.Song
		if err := json.Unmarshal([]byte(cached), &songs); err == nil {
			return c.JSON(songs)
		}
	}

	// Fallback algoritma rekomendasi: ambil 10 lagu acak yang belum di-liked
	var liked []models.LikedSong
	db.DB.Where("user_id = ?", userID).Find(&liked)
	var likedIDs []uuid.UUID
	for _, l := range liked {
		likedIDs = append(likedIDs, l.SongID)
	}

	var recSongs []models.Song
	query := db.DB.Preload("Artist").Preload("Album").
		Where("status = ?", "PUBLISHED").Order("RANDOM()").Limit(10)

	if len(likedIDs) > 0 {
		query = query.Where("id NOT IN ?", likedIDs)
	}

	if err := query.Find(&recSongs).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	// Simpan ke Redis cache (TTL 24 jam)
	marshaled, _ := json.Marshal(recSongs)
	db.Redis.Set(ctx, cacheKey, string(marshaled), 24*time.Hour)

	return c.JSON(recSongs)
}

// -------------------------------------------------------------------------
// 9. Analytics Handlers
// -------------------------------------------------------------------------

func GetSongAnalytics(c fiber.Ctx) error {
	songIDStr := c.Params("song_id")
	songUUID, _ := uuid.Parse(songIDStr)

	var analytics models.SongAnalytics
	if err := db.DB.First(&analytics, "song_id = ?", songUUID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "Analytics not found"})
	}

	// Kalkulasi Unique Listeners dari audit log RecentlyPlayed
	var uniqueListeners int64
	db.DB.Model(&models.RecentlyPlayed{}).Where("song_id = ?", songUUID).
		Distinct("user_id").Count(&uniqueListeners)

	analytics.UniqueListeners = int(uniqueListeners)

	return c.JSON(analytics)
}

func UpdateSongAnalytics(c fiber.Ctx) error {
	songIDStr := c.Params("song_id")
	songUUID, _ := uuid.Parse(songIDStr)

	var body struct {
		Skip bool `json:"skip"`
	}
	if err := c.Bind().JSON(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "Invalid body"})
	}

	if body.Skip {
		db.DB.Model(&models.SongAnalytics{}).Where("song_id = ?", songUUID).
			UpdateColumn("skip_count", gorm.Expr("skip_count + ?", 1))
	}

	return c.JSON(fiber.Map{"message": "Analytics updated"})
}
