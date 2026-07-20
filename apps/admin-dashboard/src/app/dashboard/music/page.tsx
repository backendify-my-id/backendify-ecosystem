'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useAdminDashboardContext } from '@/contexts/AdminDashboardContext';
import { API_URL } from '@/lib/api';
import {
	Card,
	CardHeader,
	CardTitle,
	CardDescription,
	CardContent,
	Badge,
	Button,
	Input,
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogDescription
} from '@monorepo/ui';
import {
	Music,
	Plus,
	Trash2,
	Edit,
	Play,
	Pause,
	Clock,
	Activity,
	CheckCircle2,
	AlertTriangle,
	RotateCcw,
	FileAudio,
	ListMusic,
	Sliders,
	Eye,
	Archive,
	TrendingUp,
	X,
	Sparkles,
	Tags
} from 'lucide-react';

interface Artist {
	ID: string;
	Name: string;
	ImageURL: string;
}

interface Album {
	ID: string;
	Title: string;
	ArtistID: string;
	Artist?: Artist;
	CoverURL: string;
	UPC?: string;
}

interface Song {
	ID: string;
	Title: string;
	AlbumID: string;
	Album?: Album;
	ArtistID: string;
	Artist?: Artist;
	AudioURL: string;
	DurationSeconds: number;
	ISRC?: string;
	Status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
	IsExplicit: boolean;
	LyricsJSON?: string;
	PublishAt?: string;
	DeletedAt?: string;
}

interface Playlist {
	ID: string;
	Name: string;
	CoverURL: string;
	IsCollaborative: boolean;
	IsGlobal: boolean;
}

interface SongAnalytics {
	PlayCount: number;
	UniqueListeners: number;
	SkipCount: number;
	SaveCount: number;
}

interface LyricLine {
	time: number;
	text: string;
}

export default function MusicCatalogPage() {
	const { token, setErrorMsg, setSuccessMsg } = useAdminDashboardContext();
	const baseGatewayUrl = API_URL.replace('/api/auth', '');

	// Tab states
	const [activeSection, setActiveSection] = useState<'catalog' | 'lyrics' | 'promotion' | 'analytics'>('catalog');

	// Metadata states
	const [artists, setArtists] = useState<Artist[]>([]);
	const [albums, setAlbums] = useState<Album[]>([]);
	const [songs, setSongs] = useState<Song[]>([]);
	const [playlists, setPlaylists] = useState<Playlist[]>([]);
	const [loading, setLoading] = useState(true);

	// Soft delete / trash filter
	const [showDeleted, setShowDeleted] = useState(false);

	// Modals states
	const [songModalOpen, setSongModalOpen] = useState(false);
	const [editingSong, setEditingSong] = useState<Song | null>(null);

	// Form states
	const [songTitle, setSongTitle] = useState('');
	const [songArtistID, setSongArtistID] = useState('');
	const [songAlbumID, setSongAlbumID] = useState('');
	const [songAudioURL, setSongAudioURL] = useState('');
	const [songDuration, setSongDuration] = useState(180);
	const [songISRC, setSongISRC] = useState('');
	const [songIsExplicit, setSongIsExplicit] = useState(false);
	const [songStatus, setSongStatus] = useState<'DRAFT' | 'SCHEDULED' | 'PUBLISHED'>('PUBLISHED');
	const [songPublishAt, setSongPublishAt] = useState('');

	// Artist/Album Modal states
	const [artistModalOpen, setArtistModalOpen] = useState(false);
	const [artistName, setArtistName] = useState('');
	const [artistImage, setArtistImage] = useState('');

	const [albumModalOpen, setAlbumModalOpen] = useState(false);
	const [albumTitle, setAlbumTitle] = useState('');
	const [albumArtistID, setAlbumArtistID] = useState('');
	const [albumCover, setAlbumCover] = useState('');
	const [albumUPC, setAlbumUPC] = useState('');

	// Playlist Modal states
	const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
	const [playlistName, setPlaylistName] = useState('');
	const [playlistCover, setPlaylistCover] = useState('');
	const [playlistIsCollaborative, setPlaylistIsCollaborative] = useState(false);
	const [uploadingField, setUploadingField] = useState<string | null>(null);

	// Lyrics Sync states
	const [syncSong, setSyncSong] = useState<Song | null>(null);
	const [rawLyricsText, setRawLyricsText] = useState('');
	const [syncedLines, setSyncedLines] = useState<LyricLine[]>([]);
	const [isLyricsPlaying, setIsLyricsPlaying] = useState(false);
	const [playbackTime, setPlaybackTime] = useState(0);
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const lyricTimerRef = useRef<NodeJS.Timeout | null>(null);

	// Analytics states
	const [selectedAnalyticsSong, setSelectedAnalyticsSong] = useState<Song | null>(null);
	const [songAnalytics, setSongAnalytics] = useState<SongAnalytics | null>(null);

	const fetchData = async () => {
		if (!token) return;
		setLoading(true);
		try {
			const headers = { 'Authorization': `Bearer ${token}` };

			// Fetch Artists
			const artistRes = await fetch(`${baseGatewayUrl}/api/music/admin/artists`, { headers });
			if (artistRes.ok) setArtists(await artistRes.json());

			// Fetch Albums
			const albumRes = await fetch(`${baseGatewayUrl}/api/music/admin/albums`, { headers });
			if (albumRes.ok) setAlbums(await albumRes.json());

			// Fetch Songs (all=true to load drafts/archives)
			const songRes = await fetch(`${baseGatewayUrl}/api/music/songs?all=true`, { headers });
			if (songRes.ok) setSongs(await songRes.json());

			// Fetch Playlists
			const playlistRes = await fetch(`${baseGatewayUrl}/api/music/playlists`, { headers });
			if (playlistRes.ok) setPlaylists(await playlistRes.json());

		} catch (err: any) {
			setErrorMsg('Failed to load music catalog data');
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => {
		fetchData();
	}, [token]);

	// -------------------------------------------------------------------------
	// Handlers: Artists
	// -------------------------------------------------------------------------
	const handleCreateArtist = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!artistName.trim()) return;

		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/artists`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${token}`
				},
				body: JSON.stringify({ name: artistName, image_url: artistImage })
			});

			if (res.ok) {
				setSuccessMsg('Artist created successfully!');
				setArtistModalOpen(false);
				setArtistName('');
				setArtistImage('');
				fetchData();
			} else {
				const data = await res.json();
				setErrorMsg(data.error || 'Failed to create artist');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	// -------------------------------------------------------------------------
	// Handlers: Albums
	// -------------------------------------------------------------------------
	const handleCreateAlbum = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!albumTitle.trim() || !albumArtistID) return;

		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/albums`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${token}`
				},
				body: JSON.stringify({
					title: albumTitle,
					artist_id: albumArtistID,
					cover_url: albumCover,
					upc: albumUPC
				})
			});

			if (res.ok) {
				setSuccessMsg('Album created successfully!');
				setAlbumModalOpen(false);
				setAlbumTitle('');
				setAlbumArtistID('');
				setAlbumCover('');
				setAlbumUPC('');
				fetchData();
			} else {
				const data = await res.json();
				setErrorMsg(data.error || 'Failed to create album');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, type: 'song' | 'album' | 'playlist') => {
		const file = e.target.files?.[0];
		if (!file) return;

		setUploadingField(type);
		try {
			// Tentukan folder dan bersihkan nama file
			const cleanName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
			const objectName = type === 'song' ? `songs/${cleanName}` : `covers/${cleanName}`;
			const bucketName = 'backendify-media';

			// 1. Minta Presigned PUT URL dari API Gateway
			const headers = { 
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${token}` 
			};
			
			const presignedRes = await fetch(`${baseGatewayUrl}/api/storage/presigned`, {
				method: 'POST',
				headers,
				body: JSON.stringify({
					bucket: bucketName,
					object: objectName
				})
			});

			if (!presignedRes.ok) {
				throw new Error('Failed to get upload signature');
			}

			const { url, object } = await presignedRes.json();
			if (!url || !object) throw new Error('Empty upload URL or object name');

			// 2. Unggah langsung ke MinIO S3 via Presigned URL
			const uploadRes = await fetch(url, {
				method: 'PUT',
				headers: {
					'Content-Type': file.type
				},
				body: file
			});

			if (!uploadRes.ok) {
				throw new Error('Failed to upload file to storage');
			}

			// 3. Buat URL publik serving
			const publicUrl = `${baseGatewayUrl}/api/storage/files/${object}`;
			
			if (type === 'song') {
				setSongAudioURL(publicUrl);
			} else if (type === 'album') {
				setAlbumCover(publicUrl);
			} else if (type === 'playlist') {
				setPlaylistCover(publicUrl);
			}

			setSuccessMsg(`File uploaded successfully!`);
		} catch (err: any) {
			console.error(err);
			setErrorMsg(err.message || 'Failed to upload file.');
		} finally {
			setUploadingField(null);
			e.target.value = '';
		}
	};

	// -------------------------------------------------------------------------
	// Handlers: Songs
	// -------------------------------------------------------------------------
	const handleOpenSongModal = (song: Song | null) => {
		if (song) {
			setEditingSong(song);
			setSongTitle(song.Title);
			setSongArtistID(song.ArtistID);
			setSongAlbumID(song.AlbumID);
			setSongAudioURL(song.AudioURL);
			setSongDuration(song.DurationSeconds);
			setSongISRC(song.ISRC || '');
			setSongIsExplicit(song.IsExplicit);
			setSongStatus(song.Status === 'ARCHIVED' ? 'DRAFT' : song.Status);
		} else {
			setEditingSong(null);
			setSongTitle('');
			setSongArtistID(artists[0]?.ID || '');
			setSongAlbumID(albums[0]?.ID || '');
			setSongAudioURL('');
			setSongDuration(180);
			setSongISRC('');
			setSongIsExplicit(false);
			setSongStatus('PUBLISHED');
		}
		setSongModalOpen(true);
	};

	const handleSaveSong = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!songTitle.trim() || !songArtistID || !songAlbumID || !songAudioURL) return;

		const payload = {
			title: songTitle,
			artist_id: songArtistID,
			album_id: songAlbumID,
			audio_url: songAudioURL,
			duration_seconds: Number(songDuration),
			isrc: songISRC,
			is_explicit: songIsExplicit,
			status: songStatus,
			publish_at: songPublishAt || new Date().toISOString()
		};

		try {
			const url = editingSong
				? `${baseGatewayUrl}/api/music/admin/songs/${editingSong.ID}`
				: `${baseGatewayUrl}/api/music/admin/songs`;

			const method = editingSong ? 'PUT' : 'POST';

			const res = await fetch(url, {
				method,
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${token}`
				},
				body: JSON.stringify(payload)
			});

			if (res.ok) {
				setSuccessMsg(editingSong ? 'Song details updated!' : 'New song created and transcoding scheduled!');
				setSongModalOpen(false);
				fetchData();
			} else {
				const data = await res.json();
				setErrorMsg(data.error || 'Failed to save song');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	const handleDeleteSong = async (song: Song) => {
		if (!confirm(`Are you sure you want to soft-delete "${song.Title}"? It will be moved to the Trash Bin.`)) return;

		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/songs/${song.ID}`, {
				method: 'DELETE',
				headers: { 'Authorization': `Bearer ${token}` }
			});

			if (res.ok) {
				setSuccessMsg('Song soft-deleted successfully!');
				fetchData();
			} else {
				setErrorMsg('Failed to delete song');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	const handleRestoreSong = async (song: Song) => {
		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/songs/${song.ID}/restore`, {
				method: 'POST',
				headers: { 'Authorization': `Bearer ${token}` }
			});

			if (res.ok) {
				setSuccessMsg('Song restored from Trash Bin!');
				fetchData();
			} else {
				setErrorMsg('Failed to restore song');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	const handleTakedownSong = async (song: Song) => {
		if (!confirm(`Perform instant copyright takedown for "${song.Title}"? This will archive it.`)) return;

		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/songs/${song.ID}/takedown`, {
				method: 'POST',
				headers: { 'Authorization': `Bearer ${token}` }
			});

			if (res.ok) {
				setSuccessMsg('Song archived successfully via copyright takedown!');
				fetchData();
			} else {
				setErrorMsg('Failed to take down song');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	// -------------------------------------------------------------------------
	// Handlers: Official Playlists
	// -------------------------------------------------------------------------
	const handleCreatePlaylist = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!playlistName.trim()) return;

		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/playlists`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${token}`
				},
				body: JSON.stringify({
					name: playlistName,
					cover_url: playlistCover || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400',
					is_collaborative: playlistIsCollaborative,
					is_global: true // Admin creating global playlist
				})
			});

			if (res.ok) {
				setSuccessMsg('Official Global Playlist created!');
				setPlaylistModalOpen(false);
				setPlaylistName('');
				setPlaylistCover('');
				setPlaylistIsCollaborative(false);
				fetchData();
			} else {
				setErrorMsg('Failed to create playlist');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	// -------------------------------------------------------------------------
	// Handlers: Interactive Lyrics Synchronizer
	// -------------------------------------------------------------------------
	const startLyricsTool = (song: Song) => {
		setSyncSong(song);
		setRawLyricsText(
			song.LyricsJSON
				? JSON.parse(song.LyricsJSON).map((l: LyricLine) => l.text).join('\n')
				: 'Paste your lyrics here...\nOne line per paragraph.'
		);
		setSyncedLines([]);
		setActiveSection('lyrics');
	};

	const handleLyricsPlayPause = () => {
		if (!syncSong) return;
		if (!audioRef.current) {
			audioRef.current = new Audio(syncSong.AudioURL);
		}

		if (isLyricsPlaying) {
			audioRef.current.pause();
			setIsLyricsPlaying(false);
			if (lyricTimerRef.current) clearInterval(lyricTimerRef.current);
		} else {
			audioRef.current.play().catch(() => setErrorMsg('Failed to play audio resource'));
			setIsLyricsPlaying(true);
			lyricTimerRef.current = setInterval(() => {
				if (audioRef.current) setPlaybackTime(audioRef.current.currentTime);
			}, 100);
		}
	};

	const recordTimestamp = () => {
		if (!audioRef.current || !isLyricsPlaying) return;

		const currentTimestamp = audioRef.current.currentTime;
		const lines = rawLyricsText.split('\n').map(l => l.trim()).filter(Boolean);
		const currentIndex = syncedLines.length;

		if (currentIndex < lines.length) {
			const newLine: LyricLine = {
				time: Math.round(currentTimestamp * 10) / 10,
				text: lines[currentIndex]
			};
			setSyncedLines([...syncedLines, newLine]);
		}
	};

	const saveSyncedLyrics = async () => {
		if (!syncSong || syncedLines.length === 0) return;

		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/songs/${syncSong.ID}/lyrics`, {
				method: 'PUT',
				headers: {
					'Content-Type': 'application/json',
					'Authorization': `Bearer ${token}`
				},
				body: JSON.stringify({ lyrics_json: JSON.stringify(syncedLines) })
			});

			if (res.ok) {
				setSuccessMsg('Interactive lyrics synced and saved successfully!');
				fetchData();
				// Reset states
				if (audioRef.current) {
					audioRef.current.pause();
					audioRef.current = null;
				}
				setIsLyricsPlaying(false);
				setSyncSong(null);
				setActiveSection('catalog');
			} else {
				setErrorMsg('Failed to save synchronized lyrics');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	// -------------------------------------------------------------------------
	// Handlers: Track Performance Analytics
	// -------------------------------------------------------------------------
	const handleSelectAnalytics = async (song: Song) => {
		setSelectedAnalyticsSong(song);
		try {
			const res = await fetch(`${baseGatewayUrl}/api/music/admin/analytics/${song.ID}`, {
				headers: { 'Authorization': `Bearer ${token}` }
			});
			if (res.ok) {
				setSongAnalytics(await res.json());
				setActiveSection('analytics');
			} else {
				setErrorMsg('Failed to retrieve performance analytics');
			}
		} catch {
			setErrorMsg('Failed to connect to gateway');
		}
	};

	return (
		<div className="space-y-6">
			{/* Sub Navigation Tabs */}
			<div className="flex border-b border-border/20 gap-6">
				<button
					onClick={() => setActiveSection('catalog')}
					className={`pb-2.5 text-xs font-extrabold uppercase tracking-widest bg-transparent border-b-2 cursor-pointer transition-all duration-0 ${
						activeSection === 'catalog'
							? 'border-primary text-foreground'
							: 'border-transparent text-muted-foreground/60 hover:text-foreground'
					}`}
				>
					<Music className="inline-block h-3.5 w-3.5 mr-1.5" />
					Catalog CRUD
				</button>
				<button
					onClick={() => setActiveSection('lyrics')}
					className={`pb-2.5 text-xs font-extrabold uppercase tracking-widest bg-transparent border-b-2 cursor-pointer transition-all duration-0 ${
						activeSection === 'lyrics'
							? 'border-primary text-foreground'
							: 'border-transparent text-muted-foreground/60 hover:text-foreground'
					}`}
				>
					<Clock className="inline-block h-3.5 w-3.5 mr-1.5" />
					Lyrics Sync
				</button>
				<button
					onClick={() => setActiveSection('promotion')}
					className={`pb-2.5 text-xs font-extrabold uppercase tracking-widest bg-transparent border-b-2 cursor-pointer transition-all duration-0 ${
						activeSection === 'promotion'
							? 'border-primary text-foreground'
							: 'border-transparent text-muted-foreground/60 hover:text-foreground'
					}`}
				>
					<ListMusic className="inline-block h-3.5 w-3.5 mr-1.5" />
					Global Playlists
				</button>
				<button
					onClick={() => setActiveSection('analytics')}
					className={`pb-2.5 text-xs font-extrabold uppercase tracking-widest bg-transparent border-b-2 cursor-pointer transition-all duration-0 ${
						activeSection === 'analytics'
							? 'border-primary text-foreground'
							: 'border-transparent text-muted-foreground/60 hover:text-foreground'
					}`}
				>
					<TrendingUp className="inline-block h-3.5 w-3.5 mr-1.5" />
					Analytics
				</button>
			</div>

			{/* =========================================================================
          SECTION: CATALOG CRUD
          ========================================================================= */}
			{activeSection === 'catalog' && (
				<div className="space-y-6">
					<div className="flex justify-between items-center flex-wrap gap-4">
						<div className="flex gap-2">
							<Button size="sm" onClick={() => setArtistModalOpen(true)} className="text-xs bg-primary/10 border-primary/20 text-primary">
								<Plus className="h-3.5 w-3.5 mr-1" /> Add Artist
							</Button>
							<Button size="sm" onClick={() => setAlbumModalOpen(true)} className="text-xs bg-primary/10 border-primary/20 text-primary">
								<Plus className="h-3.5 w-3.5 mr-1" /> Add Album
							</Button>
							<Button size="sm" onClick={() => handleOpenSongModal(null)} className="text-xs bg-primary text-white">
								<Plus className="h-3.5 w-3.5 mr-1" /> Add Song
							</Button>
						</div>

						<div className="flex items-center gap-2">
							<span className="text-xs text-muted-foreground">Filter:</span>
							<Button
								size="sm"
								variant="ghost"
								onClick={() => setShowDeleted(!showDeleted)}
								className={`text-xs ${showDeleted ? 'bg-destructive/10 text-destructive' : 'text-foreground'}`}
							>
								{showDeleted ? <Trash2 className="h-3.5 w-3.5 mr-1" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
								{showDeleted ? 'Show Trash Bin' : 'Show All Catalog'}
							</Button>
						</div>
					</div>

					<Card className="bg-card/40 border-border/40">
						<CardHeader>
							<CardTitle className="text-sm font-bold uppercase tracking-wider">
								{showDeleted ? 'Trash Bin / Deleted Catalog' : 'Catalog Metadata Manager'}
							</CardTitle>
							<CardDescription className="text-xs">
								Manage licensing, release metadata, soft-delete restoration, and trigger HLS adaptive transcoding.
							</CardDescription>
						</CardHeader>
						<CardContent>
							{loading ? (
								<p className="text-xs text-muted-foreground">Syncing catalog details...</p>
							) : (
								<div className="overflow-x-auto">
									<table className="w-full text-left border-collapse text-xs">
										<thead>
											<tr className="border-b border-border/20 text-muted-foreground/75 font-semibold">
												<th className="py-2.5 px-3">Title / Artist</th>
												<th className="py-2.5 px-3">Album / Year</th>
												<th className="py-2.5 px-3">ISRC / License</th>
												<th className="py-2.5 px-3">Status</th>
												<th className="py-2.5 px-3 text-right">Actions</th>
											</tr>
										</thead>
										<tbody>
											{songs
												.filter(s => showDeleted ? s.DeletedAt !== undefined : s.DeletedAt === undefined)
												.map((song) => (
													<tr key={song.ID} className="border-b border-border/10 hover:bg-muted/5 transition-colors duration-0">
														<td className="py-3 px-3">
															<div className="font-bold flex items-center gap-2">
																{song.Title}
																{song.IsExplicit && <Badge variant="outline" className="text-[8px] px-1 py-0 border-rose-500 text-rose-500 font-bold uppercase">E</Badge>}
															</div>
															<div className="text-[10px] text-muted-foreground">{song.Artist?.Name || 'Unknown Artist'}</div>
														</td>
														<td className="py-3 px-3">
															<div>{song.Album?.Title || 'Single'}</div>
															<div className="text-[10px] text-muted-foreground">{song.PublishAt ? new Date(song.PublishAt).getFullYear() : '-'}</div>
														</td>
														<td className="py-3 px-3 font-mono text-[10px]">
															{song.ISRC || 'NO ISRC'}
														</td>
														<td className="py-3 px-3">
															<Badge
																variant="outline"
																className={`text-[9px] font-bold ${
																	song.Status === 'PUBLISHED'
																		? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
																		: song.Status === 'DRAFT'
																		? 'bg-amber-500/10 border-amber-500/30 text-amber-500'
																		: 'bg-zinc-500/10 border-zinc-500/30 text-zinc-400'
																}`}
															>
																{song.Status}
															</Badge>
														</td>
														<td className="py-3 px-3 text-right space-x-2">
															{showDeleted ? (
																<Button size="icon" variant="ghost" onClick={() => handleRestoreSong(song)} title="Restore">
																	<RotateCcw className="h-3.5 w-3.5 text-emerald-500" />
																</Button>
															) : (
																<>
																	<Button size="icon" variant="ghost" onClick={() => handleSelectAnalytics(song)} title="Analytics">
																		<TrendingUp className="h-3.5 w-3.5 text-primary" />
																	</Button>
																	<Button size="icon" variant="ghost" onClick={() => startLyricsTool(song)} title="Sync Lyrics">
																		<Clock className="h-3.5 w-3.5 text-amber-500" />
																	</Button>
																	<Button size="icon" variant="ghost" onClick={() => handleOpenSongModal(song)} title="Edit">
																		<Edit className="h-3.5 w-3.5 text-muted-foreground" />
																	</Button>
																	<Button size="icon" variant="ghost" onClick={() => handleTakedownSong(song)} title="Copyright Takedown">
																		<Archive className="h-3.5 w-3.5 text-amber-600" />
																	</Button>
																	<Button size="icon" variant="ghost" onClick={() => handleDeleteSong(song)} title="Trash Bin">
																		<Trash2 className="h-3.5 w-3.5 text-rose-500" />
																	</Button>
																</>
															)}
														</td>
													</tr>
												))}
										</tbody>
									</table>
								</div>
							)}
						</CardContent>
					</Card>
				</div>
			)}

			{/* =========================================================================
          SECTION: INTERACTIVE LYRICS SYNC
          ========================================================================= */}
			{activeSection === 'lyrics' && (
				<div className="space-y-6">
					{!syncSong ? (
						<Card className="bg-card/40 border-border/40">
							<CardHeader>
								<CardTitle className="text-sm font-bold uppercase tracking-wider">Select Song for Lyrics Sync</CardTitle>
								<CardDescription className="text-xs">Choose a song from your catalog to synchronize lyrics timestamps real-time.</CardDescription>
							</CardHeader>
							<CardContent className="space-y-2">
								{songs.map(song => (
									<div key={song.ID} className="flex justify-between items-center p-3 border border-border/20 rounded-xl bg-card">
										<div>
											<p className="font-bold text-xs">{song.Title}</p>
											<p className="text-[10px] text-muted-foreground">{song.Artist?.Name}</p>
										</div>
										<Button size="sm" onClick={() => startLyricsTool(song)} className="text-xs bg-primary text-white">
											Select Sync
										</Button>
									</div>
								))}
							</CardContent>
						</Card>
					) : (
						<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
							{/* Raw Lyrics Input & Player */}
							<Card className="bg-card/40 border-border/40 h-fit">
								<CardHeader>
									<CardTitle className="text-sm font-bold uppercase tracking-wider">Lyrics Input & Controller</CardTitle>
									<CardDescription className="text-xs">
										Song: <span className="font-bold text-foreground">{syncSong.Title}</span> - {syncSong.Artist?.Name}
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									<div className="space-y-1">
										<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Source Lyrics (One line per paragraph)</label>
										<textarea
											rows={10}
											className="w-full text-xs p-3 rounded-xl bg-background border border-border/60 text-foreground resize-none"
											value={rawLyricsText}
											onChange={(e) => setRawLyricsText(e.target.value)}
										/>
									</div>

									{/* Audio controller interface */}
									<div className="flex items-center justify-between p-3 bg-muted/10 border border-border/30 rounded-xl">
										<Button size="icon" onClick={handleLyricsPlayPause} className="bg-primary text-white rounded-full h-10 w-10">
											{isLyricsPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
										</Button>
										<div className="text-right">
											<p className="text-[10px] uppercase font-bold text-muted-foreground">Playback Time</p>
											<p className="font-mono text-sm">{Math.round(playbackTime * 10) / 10}s</p>
										</div>
									</div>

									{/* Sync Trigger button */}
									<Button
										disabled={!isLyricsPlaying}
										onClick={recordTimestamp}
										className="w-full text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black py-3 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
									>
										<Sparkles className="h-4 w-4" /> Tap Here to Set Time for Next Line
									</Button>
								</CardContent>
							</Card>

							{/* Real-time Sync Result Preview */}
							<Card className="bg-card/40 border-border/40">
								<CardHeader>
									<CardTitle className="text-sm font-bold uppercase tracking-wider">Time-Synced Lyrics Preview</CardTitle>
									<CardDescription className="text-xs">Taped timestamps matching each line of lyrics.</CardDescription>
								</CardHeader>
								<CardContent className="space-y-4">
									<div className="h-[280px] overflow-y-auto border border-border/20 rounded-xl p-3 bg-background/50 space-y-2">
										{syncedLines.length === 0 ? (
											<p className="text-xs text-muted-foreground italic text-center pt-24">No lines synced yet. Play audio and tap set timestamps!</p>
										) : (
											syncedLines.map((line, idx) => (
												<div key={idx} className="flex justify-between items-center text-xs p-2 border-b border-border/10">
													<span className="text-muted-foreground font-mono">[{line.time}s]</span>
													<span className="font-bold text-foreground text-right">{line.text}</span>
												</div>
											))
										)}
									</div>

									<div className="flex gap-3">
										<Button
											variant="outline"
											onClick={() => {
												if (audioRef.current) {
													audioRef.current.pause();
													audioRef.current = null;
												}
												setIsLyricsPlaying(false);
												setSyncSong(null);
												setActiveSection('catalog');
											}}
											className="w-full text-xs text-foreground border-border/40"
										>
											Cancel
										</Button>
										<Button
											disabled={syncedLines.length === 0}
											onClick={saveSyncedLyrics}
											className="w-full text-xs font-bold bg-primary text-white"
										>
											Save Lyrics Settings
										</Button>
									</div>
								</CardContent>
							</Card>
						</div>
					)}
				</div>
			)}

			{/* =========================================================================
          SECTION: OFFICIAL GLOBAL PLAYLISTS
          ========================================================================= */}
			{activeSection === 'promotion' && (
				<div className="space-y-6">
					<div className="flex justify-between items-center">
						<h3 className="text-sm font-bold uppercase tracking-wider">Official Global Playlists</h3>
						<Button size="sm" onClick={() => setPlaylistModalOpen(true)} className="text-xs bg-primary text-white">
							<Plus className="h-3.5 w-3.5 mr-1" /> Create Global Playlist
						</Button>
					</div>

					<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
						{playlists.filter(p => p.IsGlobal).map(playlist => (
							<Card key={playlist.ID} className="bg-card/40 border-border/40">
								<CardHeader className="flex flex-row items-center gap-4">
									<img src={playlist.CoverURL} alt={playlist.Name} className="h-12 w-12 rounded-lg object-cover" />
									<div>
										<CardTitle className="text-xs font-bold uppercase tracking-wider">{playlist.Name}</CardTitle>
										<CardDescription className="text-[10px]">
											{playlist.IsCollaborative ? 'Collaborative' : 'Official Platform Curated'}
										</CardDescription>
									</div>
								</CardHeader>
								<CardContent className="flex justify-end gap-2 border-t border-border/10 pt-3">
									<Button size="sm" variant="ghost" className="text-xs text-rose-500">
										<Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
									</Button>
									<Button size="sm" variant="ghost" className="text-xs text-primary">
										<Edit className="h-3.5 w-3.5 mr-1" /> Add Songs
									</Button>
								</CardContent>
							</Card>
						))}
					</div>
				</div>
			)}

			{/* =========================================================================
          SECTION: TRACK PERFORMANCE ANALYTICS
          ========================================================================= */}
			{activeSection === 'analytics' && (
				<div className="space-y-6">
					{!selectedAnalyticsSong ? (
						<Card className="bg-card/40 border-border/40">
							<CardHeader>
								<CardTitle className="text-sm font-bold uppercase tracking-wider">Select Song for Analytics</CardTitle>
								<CardDescription className="text-xs">Choose a song from your catalog to view play logs, skips, and library saves count.</CardDescription>
							</CardHeader>
							<CardContent className="space-y-2">
								{songs.map(song => (
									<div key={song.ID} className="flex justify-between items-center p-3 border border-border/20 rounded-xl bg-card">
										<div>
											<p className="font-bold text-xs">{song.Title}</p>
											<p className="text-[10px] text-muted-foreground">{song.Artist?.Name}</p>
										</div>
										<Button size="sm" onClick={() => handleSelectAnalytics(song)} className="text-xs bg-primary text-white">
											View Analytics
										</Button>
									</div>
								))}
							</CardContent>
						</Card>
					) : (
						<div className="space-y-6">
							<div className="flex justify-between items-center">
								<div>
									<h3 className="text-sm font-bold uppercase tracking-wider">{selectedAnalyticsSong.Title}</h3>
									<p className="text-xs text-muted-foreground">{selectedAnalyticsSong.Artist?.Name} - {selectedAnalyticsSong.Album?.Title}</p>
								</div>
								<Button size="sm" variant="outline" onClick={() => setSelectedAnalyticsSong(null)} className="text-xs text-foreground border-border/40">
									Back to Catalog
								</Button>
							</div>

							{songAnalytics && (
								<div className="grid grid-cols-1 md:grid-cols-4 gap-6">
									<Card className="bg-card/40 border-border/40">
										<CardHeader>
											<CardDescription className="text-[10px] font-bold uppercase tracking-wider">Total Plays</CardDescription>
											<CardTitle className="text-2xl font-black">{songAnalytics.PlayCount.toLocaleString()}</CardTitle>
										</CardHeader>
									</Card>
									<Card className="bg-card/40 border-border/40">
										<CardHeader>
											<CardDescription className="text-[10px] font-bold uppercase tracking-wider">Unique Listeners</CardDescription>
											<CardTitle className="text-2xl font-black">{songAnalytics.UniqueListeners.toLocaleString()}</CardTitle>
										</CardHeader>
									</Card>
									<Card className="bg-card/40 border-border/40">
										<CardHeader>
											<CardDescription className="text-[10px] font-bold uppercase tracking-wider">Skips Count</CardDescription>
											<CardTitle className="text-2xl font-black text-rose-400">{songAnalytics.SkipCount.toLocaleString()}</CardTitle>
										</CardHeader>
									</Card>
									<Card className="bg-card/40 border-border/40">
										<CardHeader>
											<CardDescription className="text-[10px] font-bold uppercase tracking-wider">Library Saves</CardDescription>
											<CardTitle className="text-2xl font-black text-emerald-400">{songAnalytics.SaveCount.toLocaleString()}</CardTitle>
										</CardHeader>
									</Card>
								</div>
							)}
						</div>
					)}
				</div>
			)}

			{/* =========================================================================
          MODALS & FORMS
          ========================================================================= */}

			{/* Add/Edit Song Dialog */}
			<Dialog open={songModalOpen} onOpenChange={setSongModalOpen}>
				<DialogHeader>
					<DialogTitle>{editingSong ? 'Edit Song Settings' : 'Upload & Add New Song'}</DialogTitle>
					<DialogDescription>Input release metadata, licensing codes, and schedule publication options.</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleSaveSong} className="space-y-4 pt-4">
					<div className="grid grid-cols-2 gap-4">
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Title</label>
							<Input value={songTitle} onChange={e => setSongTitle(e.target.value)} required />
						</div>
						<div className="space-y-1">
							<div className="flex justify-between items-center">
								<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Audio File (or URL)</label>
								{uploadingField === 'song' && <span className="text-[9px] text-primary animate-pulse font-bold">Uploading...</span>}
							</div>
							<div className="flex gap-2">
								<Input 
									value={songAudioURL} 
									onChange={e => setSongAudioURL(e.target.value)} 
									placeholder="Paste URL or upload file" 
									required 
									className="flex-1 text-xs"
								/>
								<div className="relative shrink-0">
									<Button 
										type="button" 
										variant="outline" 
										className="text-xs h-9 cursor-pointer border-border/40 bg-transparent hover:bg-muted/10"
										disabled={uploadingField !== null}
									>
										Upload
									</Button>
									<input 
										type="file" 
										accept="audio/*" 
										onChange={e => handleUploadFile(e, 'song')}
										className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
										disabled={uploadingField !== null}
									/>
								</div>
							</div>
						</div>
					</div>

					<div className="grid grid-cols-2 gap-4">
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Artist</label>
							<select
								value={songArtistID}
								onChange={e => setSongArtistID(e.target.value)}
								className="w-full text-xs p-2.5 rounded-xl bg-card border border-border/60 text-foreground"
							>
								{artists.map(a => <option key={a.ID} value={a.ID}>{a.Name}</option>)}
							</select>
						</div>
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Album</label>
							<select
								value={songAlbumID}
								onChange={e => setSongAlbumID(e.target.value)}
								className="w-full text-xs p-2.5 rounded-xl bg-card border border-border/60 text-foreground"
							>
								{albums.map(a => <option key={a.ID} value={a.ID}>{a.Title}</option>)}
							</select>
						</div>
					</div>

					<div className="grid grid-cols-3 gap-4">
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">ISRC Code</label>
							<Input value={songISRC} onChange={e => setSongISRC(e.target.value)} placeholder="US-RC1-23-45678" />
						</div>
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Duration (Secs)</label>
							<Input type="number" value={songDuration} onChange={e => setSongDuration(Number(e.target.value))} />
						</div>
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Status</label>
							<select
								value={songStatus}
								onChange={e => setSongStatus(e.target.value as any)}
								className="w-full text-xs p-2.5 rounded-xl bg-card border border-border/60 text-foreground"
							>
								<option value="PUBLISHED">Published</option>
								<option value="DRAFT">Draft</option>
								<option value="SCHEDULED">Scheduled</option>
							</select>
						</div>
					</div>

					<div className="flex items-center gap-2 pt-2">
						<input
							type="checkbox"
							id="explicit"
							checked={songIsExplicit}
							onChange={e => setSongIsExplicit(e.target.checked)}
						/>
						<label htmlFor="explicit" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
							Mark as Explicit Content (Parental Advisory)
						</label>
					</div>

					<div className="flex justify-end gap-3 pt-4 border-t border-border/20">
						<Button variant="outline" type="button" onClick={() => setSongModalOpen(false)}>Cancel</Button>
						<Button type="submit" className="bg-primary text-white">Save Song</Button>
					</div>
				</form>
			</Dialog>

			{/* Add Artist Dialog */}
			<Dialog open={artistModalOpen} onOpenChange={setArtistModalOpen}>
				<DialogHeader>
					<DialogTitle>Add New Artist Profile</DialogTitle>
					<DialogDescription>Register name and visual profile picture for index search reference.</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleCreateArtist} className="space-y-4 pt-4">
					<div className="space-y-1">
						<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Artist Name</label>
						<Input value={artistName} onChange={e => setArtistName(e.target.value)} required />
					</div>
					<div className="space-y-1">
						<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Profile Picture URL</label>
						<Input value={artistImage} onChange={e => setArtistImage(e.target.value)} placeholder="http://..." />
					</div>
					<div className="flex justify-end gap-3 pt-4 border-t border-border/20">
						<Button variant="outline" type="button" onClick={() => setArtistModalOpen(false)}>Cancel</Button>
						<Button type="submit" className="bg-primary text-white">Create Profile</Button>
					</div>
				</form>
			</Dialog>

			{/* Add Album Dialog */}
			<Dialog open={albumModalOpen} onOpenChange={setAlbumModalOpen}>
				<DialogHeader>
					<DialogTitle>Add New Album / Single Record</DialogTitle>
					<DialogDescription>Group track releases under a unified UPC license and artwork cover.</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleCreateAlbum} className="space-y-4 pt-4">
					<div className="grid grid-cols-2 gap-4">
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Album Title</label>
							<Input value={albumTitle} onChange={e => setAlbumTitle(e.target.value)} required />
						</div>
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">UPC Barcode</label>
							<Input value={albumUPC} onChange={e => setAlbumUPC(e.target.value)} placeholder="012345678901" />
						</div>
					</div>

					<div className="grid grid-cols-2 gap-4">
						<div className="space-y-1">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Artist</label>
							<select
								value={albumArtistID}
								onChange={e => setAlbumArtistID(e.target.value)}
								className="w-full text-xs p-2.5 rounded-xl bg-card border border-border/60 text-foreground"
							>
								<option value="">Select Artist...</option>
								{artists.map(a => <option key={a.ID} value={a.ID}>{a.Name}</option>)}
							</select>
						</div>
						<div className="space-y-1">
							<div className="flex justify-between items-center">
								<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Cover Artwork (or URL)</label>
								{uploadingField === 'album' && <span className="text-[9px] text-primary animate-pulse font-bold">Uploading...</span>}
							</div>
							<div className="flex gap-2">
								<Input 
									value={albumCover} 
									onChange={e => setAlbumCover(e.target.value)} 
									placeholder="Paste URL or upload image" 
									required 
									className="flex-1 text-xs"
								/>
								<div className="relative shrink-0">
									<Button 
										type="button" 
										variant="outline" 
										className="text-xs h-9 cursor-pointer border-border/40 bg-transparent hover:bg-muted/10"
										disabled={uploadingField !== null}
									>
										Upload
									</Button>
									<input 
										type="file" 
										accept="image/*" 
										onChange={e => handleUploadFile(e, 'album')}
										className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
										disabled={uploadingField !== null}
									/>
								</div>
							</div>
						</div>
					</div>

					<div className="flex justify-end gap-3 pt-4 border-t border-border/20">
						<Button variant="outline" type="button" onClick={() => setAlbumModalOpen(false)}>Cancel</Button>
						<Button type="submit" className="bg-primary text-white">Create Album</Button>
					</div>
				</form>
			</Dialog>

			{/* Global Playlist Dialog */}
			<Dialog open={playlistModalOpen} onOpenChange={setPlaylistModalOpen}>
				<DialogHeader>
					<DialogTitle>Create Official Global Playlist</DialogTitle>
					<DialogDescription>This playlist will be curated by admins and displayed globally on the client home page.</DialogDescription>
				</DialogHeader>
				<form onSubmit={handleCreatePlaylist} className="space-y-4 pt-4">
					<div className="space-y-1">
						<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Playlist Name</label>
						<Input value={playlistName} onChange={e => setPlaylistName(e.target.value)} placeholder="e.g. Hits Viral Indonesia" required />
					</div>
					<div className="space-y-1">
						<div className="flex justify-between items-center">
							<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Cover Artwork (or URL)</label>
							{uploadingField === 'playlist' && <span className="text-[9px] text-primary animate-pulse font-bold">Uploading...</span>}
						</div>
						<div className="flex gap-2">
							<Input 
								value={playlistCover} 
								onChange={e => setPlaylistCover(e.target.value)} 
								placeholder="Paste URL or upload image" 
								required 
								className="flex-1 text-xs"
							/>
							<div className="relative shrink-0">
								<Button 
									type="button" 
									variant="outline" 
									className="text-xs h-9 cursor-pointer border-border/40 bg-transparent hover:bg-muted/10"
									disabled={uploadingField !== null}
								>
									Upload
								</Button>
								<input 
									type="file" 
									accept="image/*" 
									onChange={e => handleUploadFile(e, 'playlist')}
									className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
									disabled={uploadingField !== null}
								/>
							</div>
						</div>
					</div>
					<div className="flex justify-end gap-3 pt-4 border-t border-border/20">
						<Button variant="outline" type="button" onClick={() => setPlaylistModalOpen(false)}>Cancel</Button>
						<Button type="submit" className="bg-primary text-white">Publish Playlist</Button>
					</div>
				</form>
			</Dialog>
		</div>
	);
}
