package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

// Artist represents a musical performer
type Artist struct {
	ID        uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	Name      string         `gorm:"uniqueIndex;not null;size:255"`
	ImageURL  string         `gorm:"size:512"`
	CreatedAt time.Time
	UpdatedAt time.Time
	DeletedAt gorm.DeletedAt `gorm:"index"`
}

// Album represents a collection of songs by an artist
type Album struct {
	ID          uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	Title       string         `gorm:"not null;size:255"`
	ArtistID    uuid.UUID      `gorm:"type:uuid;not null;index"`
	Artist      Artist         `gorm:"foreignKey:ArtistID"`
	CoverURL    string         `gorm:"size:512"`
	UPC         string         `gorm:"uniqueIndex;size:100"` // Universal Product Code
	ReleaseDate time.Time
	CreatedAt   time.Time
	UpdatedAt   time.Time
	DeletedAt   gorm.DeletedAt `gorm:"index"`
}

// Song represents an individual audio track
type Song struct {
	ID              uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	Title           string         `gorm:"not null;size:255"`
	AlbumID         uuid.UUID      `gorm:"type:uuid;not null;index"`
	Album           Album          `gorm:"foreignKey:AlbumID"`
	ArtistID        uuid.UUID      `gorm:"type:uuid;not null;index"`
	Artist          Artist         `gorm:"foreignKey:ArtistID"`
	FeatArtists     string         `gorm:"type:text"` // JSON array string of guest artists
	AudioURL        string         `gorm:"size:512"`
	LyricsJSON      string         `gorm:"type:text"` // JSON timestamped lyrics
	DurationSeconds int            `gorm:"not null"`
	ISRC            string         `gorm:"uniqueIndex;size:100"` // International Standard Recording Code
	Status          string         `gorm:"type:varchar(50);default:'DRAFT'"` // DRAFT, SCHEDULED, PUBLISHED, ARCHIVED
	IsExplicit      bool           `gorm:"default:false"`
	PublishAt       time.Time      `gorm:"index"`
	CreatedAt       time.Time
	UpdatedAt       time.Time
	DeletedAt       gorm.DeletedAt `gorm:"index"`
}

// Playlist represents a user-created collection of songs
type Playlist struct {
	ID               uuid.UUID      `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	CreatorID        uuid.UUID      `gorm:"type:uuid;not null;index"`
	Name             string         `gorm:"not null;size:255"`
	CoverURL         string         `gorm:"size:512"`
	IsCollaborative  bool           `gorm:"default:false"`
	IsGlobal         bool           `gorm:"default:false;index"` // Official Platform Playlist (Admin Only)
	CreatedAt        time.Time
	UpdatedAt        time.Time
	DeletedAt        gorm.DeletedAt `gorm:"index"`
}

// PlaylistSong is the junction table connecting playlists and songs with sorting order
type PlaylistSong struct {
	PlaylistID uuid.UUID `gorm:"type:uuid;primaryKey"`
	SongID     uuid.UUID `gorm:"type:uuid;primaryKey;index"`
	OrderIndex int       `gorm:"not null"`
	AddedAt    time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

// LikedSong represents a user's bookmarked favorite song
type LikedSong struct {
	UserID  uuid.UUID `gorm:"type:uuid;primaryKey"`
	SongID  uuid.UUID `gorm:"type:uuid;primaryKey;index"`
	LikedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

// RecentlyPlayed represents historical play events of a user
type RecentlyPlayed struct {
	ID       uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()"`
	UserID   uuid.UUID `gorm:"type:uuid;not null;index"`
	SongID   uuid.UUID `gorm:"type:uuid;not null;index"`
	PlayedAt time.Time `gorm:"default:CURRENT_TIMESTAMP"`
}

// SongAnalytics logs aggregated tracks statistics
type SongAnalytics struct {
	SongID          uuid.UUID `gorm:"type:uuid;primaryKey"`
	PlayCount       int       `gorm:"default:0"`
	UniqueListeners int       `gorm:"default:0"`
	SkipCount       int       `gorm:"default:0"`
	SaveCount       int       `gorm:"default:0"`
}
