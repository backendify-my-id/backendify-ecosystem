'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { usePlayback } from '@/contexts/PlaybackContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Badge, Button, Input, useTheme } from '@monorepo/ui';
import {
	Music,
	Play,
	Pause,
	SkipForward,
	SkipBack,
	Volume2,
	Heart,
	Search,
	Library,
	Home,
	Clock,
	SlidersHorizontal,
	Sparkles,
	LogOut,
	DownloadCloud,
	Sun,
	Moon
} from 'lucide-react';

interface Artist {
	Name: string;
}

interface Album {
	Title: string;
	CoverURL: string;
}

interface Song {
	ID: string;
	Title: string;
	AudioURL: string;
	DurationSeconds: number;
	IsExplicit: boolean;
	LyricsJSON?: string;
	Artist?: Artist;
	Album?: Album;
}

interface Playlist {
	ID: string;
	Name: string;
	CoverURL: string;
	IsCollaborative: boolean;
	IsGlobal: boolean;
}

interface LyricLine {
	time: number;
	text: string;
}

const apiBase = process.env.NEXT_PUBLIC_MUSIC_API_URL || 'http://localhost:8601/api/music';

export default function MusicDashboard() {
	const router = useRouter();
	const { theme, setTheme } = useTheme();
	const {
		currentSong,
		isPlaying,
		volume,
		currentTime,
		duration,
		queue,
		crossfade,
		equalizer,
		quality,
		setQuality,
		playSong,
		togglePlay,
		setVolume,
		seek,
		nextTrack,
		prevTrack,
		addToQueue,
		setCrossfade,
		updateEqualizer
	} = usePlayback();

	const [activeTab, setActiveTab] = useState<'home' | 'search' | 'library' | 'settings' | 'lyrics'>('home');

	// API states
	const [songs, setSongs] = useState<Song[]>([]);
	const [playlists, setPlaylists] = useState<Playlist[]>([]);
	const [likedSongs, setLikedSongs] = useState<Song[]>([]);
	const [recentlyPlayed, setRecentlyPlayed] = useState<Song[]>([]);
	const [recommendations, setRecommendations] = useState<Song[]>([]);
	const [searchQuery, setSearchQuery] = useState('');
	const [searchResults, setSearchResults] = useState<Song[]>([]);
	const [email, setEmail] = useState('');
	const [token, setToken] = useState<string | null>(null);
	const [mounted, setMounted] = useState(false);

	// Custom lyric scrolling ref
	const lyricContainerRef = useRef<HTMLDivElement | null>(null);

	// Validate Auth Session
	useEffect(() => {
		setMounted(true);
		const savedToken = localStorage.getItem('token');
		const savedEmail = localStorage.getItem('email') || '';
		if (!savedToken) {
			router.push('/login');
		} else {
			setToken(savedToken);
			setEmail(savedEmail);
		}
	}, [router]);

	const fetchDashboardData = async () => {
		if (!token) return;
		try {
			const headers = { 'Authorization': `Bearer ${token}` };

			// Get Songs
			const songsRes = await fetch(`${apiBase}/songs`, { headers });
			if (songsRes.ok) {
				const data = await songsRes.json();
				setSongs(data || []);
			}

			// Get Playlists
			const playlistsRes = await fetch(`${apiBase}/playlists`, { headers });
			if (playlistsRes.ok) {
				const data = await playlistsRes.json();
				setPlaylists(data || []);
			}

			// Get Liked Songs
			const likedRes = await fetch(`${apiBase}/library/liked`, { headers });
			if (likedRes.ok) {
				const data = await likedRes.json();
				setLikedSongs(data || []);
			}

			// Get Recently Played
			const historyRes = await fetch(`${apiBase}/history`, { headers });
			if (historyRes.ok) {
				const data = await historyRes.json();
				setRecentlyPlayed(data || []);
			}

			// Get Recommendations
			const recsRes = await fetch(`${apiBase}/recommendations`, { headers });
			if (recsRes.ok) {
				const data = await recsRes.json();
				setRecommendations(data || []);
			}

		} catch (e) {
			console.error('Failed to retrieve dashboard data:', e);
		}
	};

	useEffect(() => {
		if (token) {
			fetchDashboardData();
		}
	}, [token, currentSong]);

	// Search handler using Meilisearch
	useEffect(() => {
		const delayDebounceFn = setTimeout(async () => {
			if (!searchQuery.trim() || !token) {
				setSearchResults([]);
				return;
			}
			try {
				const res = await fetch(`${apiBase}/search?q=${encodeURIComponent(searchQuery)}`, {
					headers: { 'Authorization': `Bearer ${token}` }
				});
				if (res.ok) {
					const data = await res.json();
					setSearchResults(data || []);
				}
			} catch (e) {
				console.error(e);
			}
		}, 300);

		return () => clearTimeout(delayDebounceFn);
	}, [searchQuery, token]);

	// Handle Like/Unlike Song
	const toggleLikeSong = async (song: Song) => {
		if (!token) return;
		const isLiked = likedSongs.some(s => s.ID === song.ID);
		const method = isLiked ? 'DELETE' : 'POST';
		try {
			const res = await fetch(`${apiBase}/library/liked/${song.ID}`, {
				method,
				headers: { 'Authorization': `Bearer ${token}` }
			});
			if (res.ok) {
				fetchDashboardData();
			}
		} catch (e) {
			console.error(e);
		}
	};

	const handleLogout = () => {
		localStorage.removeItem('token');
		localStorage.removeItem('email');
		document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
		router.push('/login');
	};

	// Parse lyrics array
	const getLyricsList = (): LyricLine[] => {
		if (!currentSong?.LyricsJSON) return [];
		try {
			const parsed = JSON.parse(currentSong.LyricsJSON);
			return Array.isArray(parsed) ? parsed : [];
		} catch {
			return [];
		}
	};

	const lyrics = getLyricsList() || [];

	// Find active lyric line index
	const activeLyricIndex = lyrics.reduce((acc, line, idx) => {
		if (currentTime >= line.time) return idx;
		return acc;
	}, -1);

	// Automatic scrolling of lyrics
	useEffect(() => {
		if (activeLyricIndex !== -1 && lyricContainerRef.current) {
			const activeEl = lyricContainerRef.current.children[activeLyricIndex] as HTMLElement;
			if (activeEl) {
				lyricContainerRef.current.scrollTo({
					top: activeEl.offsetTop - lyricContainerRef.current.clientHeight / 2 + activeEl.clientHeight / 2,
					behavior: 'smooth'
				});
			}
		}
	}, [activeLyricIndex]);

	// Format time
	const formatTime = (secs: number) => {
		if (isNaN(secs)) return '0:00';
		const m = Math.floor(secs / 60);
		const s = Math.floor(secs % 60).toString().padStart(2, '0');
		return `${m}:${s}`;
	};

	const isLikedActive = currentSong && likedSongs.some(s => s.ID === currentSong.ID);

	return (
		<div className="relative h-screen bg-background text-foreground overflow-hidden flex flex-col md:flex-row w-full space-y-0">
			{/* Left Navigation Sidebar */}
			<aside className="hidden md:flex w-64 border-r border-border/20 bg-card p-5 flex-col justify-between shrink-0 h-screen sticky top-0 z-20">
				<div className="space-y-6">
					<div className="flex items-center gap-3 px-2 py-1">
						<div className="p-2.5 bg-primary/10 border border-primary/20 rounded-xl shrink-0">
							<Music className="h-5 w-5 text-primary animate-pulse" />
						</div>
						<div>
							<h1 className="font-extrabold text-sm tracking-wide uppercase">Backendify</h1>
							<span className="text-[10px] text-muted-foreground font-bold tracking-widest block uppercase">Music Player</span>
						</div>
					</div>

					<nav className="space-y-1.5">
						<Button
							onClick={() => setActiveTab('home')}
							variant="ghost"
							className={`w-full justify-start text-xs font-bold uppercase tracking-wider py-2.5 px-3 rounded-xl border-none cursor-pointer ${activeTab === 'home' ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-muted/10 hover:text-foreground'
								}`}
						>
							<Home className="h-4 w-4 mr-2" /> Home
						</Button>
						<Button
							onClick={() => setActiveTab('search')}
							variant="ghost"
							className={`w-full justify-start text-xs font-bold uppercase tracking-wider py-2.5 px-3 rounded-xl border-none cursor-pointer ${activeTab === 'search' ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-muted/10 hover:text-foreground'
								}`}
						>
							<Search className="h-4 w-4 mr-2" /> Search
						</Button>
						<Button
							onClick={() => setActiveTab('library')}
							variant="ghost"
							className={`w-full justify-start text-xs font-bold uppercase tracking-wider py-2.5 px-3 rounded-xl border-none cursor-pointer ${activeTab === 'library' ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-muted/10 hover:text-foreground'
								}`}
						>
							<Library className="h-4 w-4 mr-2" /> My Library
						</Button>
						<Button
							onClick={() => setActiveTab('settings')}
							variant="ghost"
							className={`w-full justify-start text-xs font-bold uppercase tracking-wider py-2.5 px-3 rounded-xl border-none cursor-pointer ${activeTab === 'settings' ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-muted/10 hover:text-foreground'
								}`}
						>
							<SlidersHorizontal className="h-4 w-4 mr-2" /> Equalizer
						</Button>
						{currentSong && (
							<Button
								onClick={() => setActiveTab('lyrics')}
								variant="ghost"
								className={`w-full justify-start text-xs font-bold uppercase tracking-wider py-2.5 px-3 rounded-xl border-none cursor-pointer ${activeTab === 'lyrics' ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-muted/10 hover:text-foreground'
									}`}
							>
								<Sparkles className="h-4 w-4 mr-2" /> Real-time Lyrics
							</Button>
						)}
					</nav>
				</div>

				<div className="pt-4 border-t border-border/20 space-y-4">
					<div className="flex items-center justify-between gap-2 px-2">
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="shrink-0 w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
								<span className="text-[10px] font-bold text-emerald-500">M</span>
							</div>
							<div className="overflow-hidden min-w-0">
								<p className="text-[10px] font-bold tracking-wider text-muted-foreground truncate uppercase">{email.split('@')[0]}</p>
								<p className="text-[8px] font-mono text-muted-foreground/60 truncate">{email}</p>
							</div>
						</div>
						<Button
							variant="ghost"
							onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
							className="h-8 w-8 p-0 rounded-lg border-none hover:bg-muted/10 cursor-pointer flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0"
							title="Toggle Theme"
						>
							{!mounted ? (
								<div className="h-4 w-4" />
							) : theme === 'dark' ? (
								<Sun className="h-4 w-4" />
							) : (
								<Moon className="h-4 w-4" />
							)}
						</Button>
					</div>
					<Button
						onClick={handleLogout}
						variant="ghost"
						className="w-full justify-center text-[10px] font-bold uppercase tracking-wider text-rose-500 border-none cursor-pointer hover:bg-rose-500/10 py-2.5 rounded-xl"
					>
						<LogOut className="h-4 w-4 mr-2" /> Sign Out
					</Button>
				</div>
			</aside>

			{/* Main viewport */}
			<main className="flex-1 overflow-y-auto px-4 md:px-10 pb-44 md:pb-36 pt-6 relative z-10">
				{/* Background radial glow spots */}
				<div className="absolute top-0 left-1/4 w-[500px] h-[500px] rounded-full bg-primary/5 blur-[120px] pointer-events-none" />

				{/* TAB: HOME */}
				{activeTab === 'home' && (
					<div className="space-y-8">
						<div className="space-y-1">
							<p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Discover & Listen</p>
							<h2 className="text-2xl font-black tracking-tight uppercase">Music Hub</h2>
						</div>

						{/* Quick Curator Playlists */}
						<div className="space-y-3">
							<h3 className="text-xs font-extrabold uppercase tracking-widest text-muted-foreground/80">Curated Context Playlists</h3>
							<div className="grid grid-cols-2 md:grid-cols-4 gap-4">
								<Card onClick={() => setActiveTab('library')} className="bg-card/30 border-border/30 hover:bg-card/50 transition-all duration-0 cursor-pointer p-4 text-center">
									<div className="mx-auto h-10 w-10 bg-rose-500/10 rounded-xl flex items-center justify-center mb-2"><Heart className="h-5 w-5 text-rose-500" /></div>
									<p className="text-xs font-bold">Liked Songs</p>
								</Card>
								<Card className="bg-card/30 border-border/30 hover:bg-card/50 transition-all duration-0 cursor-pointer p-4 text-center">
									<div className="mx-auto h-10 w-10 bg-sky-500/10 rounded-xl flex items-center justify-center mb-2"><Sparkles className="h-5 w-5 text-sky-500" /></div>
									<p className="text-xs font-bold">Chill Vibes</p>
								</Card>
								<Card className="bg-card/30 border-border/30 hover:bg-card/50 transition-all duration-0 cursor-pointer p-4 text-center">
									<div className="mx-auto h-10 w-10 bg-amber-500/10 rounded-xl flex items-center justify-center mb-2"><Clock className="h-5 w-5 text-amber-500" /></div>
									<p className="text-xs font-bold">Workout Flow</p>
								</Card>
								<Card className="bg-card/30 border-border/30 hover:bg-card/50 transition-all duration-0 cursor-pointer p-4 text-center">
									<div className="mx-auto h-10 w-10 bg-emerald-500/10 rounded-xl flex items-center justify-center mb-2"><Music className="h-5 w-5 text-emerald-500" /></div>
									<p className="text-xs font-bold">Top 50 Local</p>
								</Card>
							</div>
						</div>

						{/* Smart Recommendations */}
						<div className="space-y-3">
							<h3 className="text-xs font-extrabold uppercase tracking-widest text-muted-foreground/80">Smart Recommendations</h3>
							<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
								{recommendations.slice(0, 4).map(song => (
									<div key={song.ID} className="flex justify-between items-center p-3 border border-border/20 rounded-xl bg-card/40 hover:bg-card/60 transition-all duration-0">
										<div className="flex items-center gap-3">
											<img src={song.Album?.CoverURL || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=200'} alt={song.Title} className="h-10 w-10 rounded-lg object-cover" />
											<div>
												<div className="flex items-center gap-1.5">
													<p className="font-bold text-xs">{song.Title}</p>
													{song.IsExplicit && <Badge variant="outline" className="text-[8px] px-1 py-0 border-rose-500 text-rose-500 font-bold uppercase">E</Badge>}
												</div>
												<p className="text-[10px] text-muted-foreground">{song.Artist?.Name}</p>
											</div>
										</div>
										<div className="flex items-center gap-2">
											<Button size="icon" variant="ghost" onClick={() => toggleLikeSong(song)}>
												<Heart className={`h-4 w-4 ${likedSongs.some(s => s.ID === song.ID) ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground'}`} />
											</Button>
											<Button size="icon" onClick={() => playSong(song)} className="bg-primary text-white rounded-full h-8 w-8">
												<Play className="h-4 w-4" />
											</Button>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* Recently Played */}
						{recentlyPlayed.length > 0 && (
							<div className="space-y-3">
								<h3 className="text-xs font-extrabold uppercase tracking-widest text-muted-foreground/80">Recently Played</h3>
								<div className="grid grid-cols-2 md:grid-cols-5 gap-4">
									{recentlyPlayed.slice(0, 5).map(song => (
										<Card key={song.ID} className="bg-card/20 border-border/20 p-3 hover:bg-card/40 transition-all duration-0">
											<div className="relative group rounded-lg overflow-hidden">
												<img src={song.Album?.CoverURL || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300'} alt={song.Title} className="aspect-square w-full object-cover rounded-lg" />
												<button onClick={() => playSong(song)} className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-0 cursor-pointer">
													<Play className="h-8 w-8 text-white fill-white" />
												</button>
											</div>
											<div className="mt-2 text-center">
												<p className="font-bold text-xs truncate">{song.Title}</p>
												<p className="text-[10px] text-muted-foreground truncate">{song.Artist?.Name}</p>
											</div>
										</Card>
									))}
								</div>
							</div>
						)}
					</div>
				)}

				{/* TAB: SEARCH */}
				{activeTab === 'search' && (
					<div className="space-y-6">
						<div className="space-y-1">
							<p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Looking for tracks?</p>
							<h2 className="text-2xl font-black tracking-tight uppercase">Search Music</h2>
						</div>

						<div className="relative">
							<Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
							<Input
								className="pl-9 h-11 text-xs w-full bg-card/40 border-border/60 rounded-xl"
								placeholder="Search songs, artists, albums, or lyrics..."
								value={searchQuery}
								onChange={e => setSearchQuery(e.target.value)}
							/>
						</div>

						{searchResults.length > 0 ? (
							<Card className="bg-card/40 border-border/40">
								<CardHeader>
									<CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Search Results</CardTitle>
								</CardHeader>
								<CardContent className="space-y-3">
									{searchResults.map(song => (
										<div key={song.ID} className="flex justify-between items-center p-3 border-b border-border/10">
											<div className="flex items-center gap-3">
												<img src={song.Album?.CoverURL || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=100'} alt={song.Title} className="h-10 w-10 rounded-lg object-cover" />
												<div>
													<div className="flex items-center gap-1.5">
														<p className="font-bold text-xs">{song.Title}</p>
														{song.IsExplicit && <Badge variant="outline" className="text-[8px] px-1 py-0 border-rose-500 text-rose-500 font-bold uppercase">E</Badge>}
													</div>
													<p className="text-[10px] text-muted-foreground">{song.Artist?.Name}</p>
												</div>
											</div>
											<div className="flex gap-2">
												<Button size="icon" variant="ghost" onClick={() => toggleLikeSong(song)}>
													<Heart className={`h-4 w-4 ${likedSongs.some(s => s.ID === song.ID) ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground'}`} />
												</Button>
												<Button size="icon" onClick={() => playSong(song)} className="bg-primary text-white rounded-full h-8 w-8">
													<Play className="h-4 w-4" />
												</Button>
											</div>
										</div>
									))}
								</CardContent>
							</Card>
						) : searchQuery.trim() ? (
							<p className="text-xs text-muted-foreground italic text-center py-12">No songs found matching your search.</p>
						) : null}
					</div>
				)}

				{/* TAB: LIBRARY */}
				{activeTab === 'library' && (
					<div className="space-y-6">
						<div className="space-y-1">
							<p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Your Private Collection</p>
							<h2 className="text-2xl font-black tracking-tight uppercase">My Music Library</h2>
						</div>

						<Card className="bg-card/40 border-border/40">
							<CardHeader>
								<CardTitle className="text-xs font-bold uppercase tracking-wider text-rose-500">Liked Songs</CardTitle>
							</CardHeader>
							<CardContent className="space-y-3">
								{likedSongs.length === 0 ? (
									<p className="text-xs text-muted-foreground italic py-12 text-center">No liked songs in your library yet. Click heart on tracks!</p>
								) : (
									likedSongs.map(song => (
										<div key={song.ID} className="flex justify-between items-center p-3 border-b border-border/10">
											<div className="flex items-center gap-3">
												<img src={song.Album?.CoverURL || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=100'} alt={song.Title} className="h-10 w-10 rounded-lg object-cover" />
												<div>
													<div className="flex items-center gap-1.5">
														<p className="font-bold text-xs">{song.Title}</p>
														{song.IsExplicit && <Badge variant="outline" className="text-[8px] px-1 py-0 border-rose-500 text-rose-500 font-bold uppercase">E</Badge>}
													</div>
													<p className="text-[10px] text-muted-foreground">{song.Artist?.Name}</p>
												</div>
											</div>
											<div className="flex gap-2">
												<Button size="icon" variant="ghost" onClick={() => toggleLikeSong(song)}>
													<Heart className="h-4 w-4 fill-rose-500 text-rose-500" />
												</Button>
												<Button size="icon" onClick={() => playSong(song)} className="bg-primary text-white rounded-full h-8 w-8">
													<Play className="h-4 w-4" />
												</Button>
											</div>
										</div>
									))
								)}
							</CardContent>
						</Card>
					</div>
				)}

				{/* TAB: SETTINGS & EQUALIZER */}
				{activeTab === 'settings' && (
					<div className="space-y-6">
						<div className="space-y-1">
							<p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Audio Optimization</p>
							<h2 className="text-2xl font-black tracking-tight uppercase">Equalizer & Quality Settings</h2>
						</div>

						<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
							{/* Web Audio Equalizer */}
							<Card className="bg-card/40 border-border/40">
								<CardHeader>
									<CardTitle className="text-xs font-bold uppercase tracking-wider">3-Band Equalizer</CardTitle>
									<CardDescription className="text-xs">Adjust sound frequencies (Gain dB).</CardDescription>
								</CardHeader>
								<CardContent className="space-y-6">
									<div className="space-y-2">
										<div className="flex justify-between text-xs">
											<span className="font-bold">Bass (200Hz)</span>
											<span className="font-mono text-primary">{equalizer.bass} dB</span>
										</div>
										<input
											type="range"
											min="-12"
											max="12"
											step="1"
											value={equalizer.bass}
											onChange={e => updateEqualizer('bass', Number(e.target.value))}
											className="w-full accent-primary bg-muted/20 h-1 rounded-lg appearance-none cursor-pointer"
										/>
									</div>
									<div className="space-y-2">
										<div className="flex justify-between text-xs">
											<span className="font-bold">Midrange (1kHz)</span>
											<span className="font-mono text-primary">{equalizer.mid} dB</span>
										</div>
										<input
											type="range"
											min="-12"
											max="12"
											step="1"
											value={equalizer.mid}
											onChange={e => updateEqualizer('mid', Number(e.target.value))}
											className="w-full accent-primary bg-muted/20 h-1 rounded-lg appearance-none cursor-pointer"
										/>
									</div>
									<div className="space-y-2">
										<div className="flex justify-between text-xs">
											<span className="font-bold">Treble (3kHz)</span>
											<span className="font-mono text-primary">{equalizer.treble} dB</span>
										</div>
										<input
											type="range"
											min="-12"
											max="12"
											step="1"
											value={equalizer.treble}
											onChange={e => updateEqualizer('treble', Number(e.target.value))}
											className="w-full accent-primary bg-muted/20 h-1 rounded-lg appearance-none cursor-pointer"
										/>
									</div>
								</CardContent>
							</Card>

							{/* Audio Quality & Crossfade */}
							<Card className="bg-card/40 border-border/40">
								<CardHeader>
									<CardTitle className="text-xs font-bold uppercase tracking-wider">Streaming Settings</CardTitle>
									<CardDescription className="text-xs">Configure bitrate limits and PWA offline modes.</CardDescription>
								</CardHeader>
								<CardContent className="space-y-6">
									<div className="space-y-2">
										<label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Audio Stream Quality</label>
										<select
											value={quality}
											onChange={e => setQuality(e.target.value as any)}
											className="w-full text-xs p-2.5 rounded-xl bg-card border border-border/60 text-foreground"
										>
											<option value="data-saver">Data Saver (96 kbps HLS)</option>
											<option value="normal">Normal Quality (128 kbps HLS)</option>
											<option value="high">High Quality (320 kbps Lossless HLS)</option>
										</select>
									</div>

									<div className="flex items-center justify-between p-3 border border-border/20 rounded-xl bg-card/20">
										<div>
											<p className="text-xs font-bold">Crossfade transition</p>
											<p className="text-[9px] text-muted-foreground">Smoothly blend songs together without delay.</p>
										</div>
										<input
											type="checkbox"
											checked={crossfade}
											onChange={e => setCrossfade(e.target.checked)}
											className="cursor-pointer"
										/>
									</div>

									<div className="flex items-center justify-between p-3 border border-border/20 rounded-emerald-500/20 bg-emerald-500/5">
										<div>
											<p className="text-xs font-bold text-emerald-400">PWA Offline Caching</p>
											<p className="text-[9px] text-muted-foreground/80">Allow download chunk caching in luring mode.</p>
										</div>
										<Badge variant="outline" className="text-[8px] border-emerald-500 text-emerald-500 font-bold uppercase flex gap-1">
											<DownloadCloud className="h-2.5 w-2.5" /> Activated
										</Badge>
									</div>
								</CardContent>
							</Card>
						</div>
					</div>
				)}

				{/* TAB: REAL-TIME LYRICS */}
				{activeTab === 'lyrics' && currentSong && (
					<div className="space-y-6">
						<div className="space-y-1 text-center">
							<p className="text-[10px] font-bold text-primary uppercase tracking-widest">Real-time Karaoke Lyrics</p>
							<h2 className="text-2xl font-black tracking-tight uppercase truncate">{currentSong.Title}</h2>
							<p className="text-xs text-muted-foreground truncate">{currentSong.Artist?.Name}</p>
						</div>

						<div
							ref={lyricContainerRef}
							className="h-[380px] overflow-y-auto scroll-smooth py-24 space-y-6 text-center select-none"
							style={{ scrollbarWidth: 'none' }}
						>
							{lyrics.length === 0 ? (
								<p className="text-xs text-muted-foreground italic pt-12">No lyrics synced for this song.</p>
							) : (
								lyrics.map((line, idx) => (
									<div
										key={idx}
										className={`text-sm font-bold uppercase tracking-wide leading-relaxed py-2 transition-all duration-0 ${idx === activeLyricIndex
											? 'text-primary scale-110 blur-0 font-black'
											: 'text-muted-foreground/35 blur-[0.5px] scale-100 font-normal'
											}`}
									>
										{line.text}
									</div>
								))
							)}
						</div>
					</div>
				)}
			</main>

			{/* Persistent bottom Mini Player */}
			{currentSong && (
				<footer className="fixed bottom-16 md:bottom-0 left-0 right-0 h-20 md:h-24 bg-card/90 border-t border-border/20 backdrop-blur-md z-30 flex items-center justify-between px-4 md:px-12 text-xs">
					{/* Progress bar at the top on mobile */}
					<div className="md:hidden absolute top-0 left-0 right-0 h-0.5 bg-muted/20">
						<div
							className="bg-primary h-full"
							style={{ width: `${(currentTime / (duration || 1)) * 100}%` }}
						/>
					</div>

					{/* Left: Song Meta */}
					<div className="flex items-center gap-3 w-[70%] md:w-1/4 min-w-0">
						<img src={currentSong.Album?.CoverURL || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=100'} alt={currentSong.Title} className="h-10 w-10 md:h-12 md:w-12 rounded-lg object-cover border border-border/10 shrink-0" />
						<div className="overflow-hidden">
							<div className="flex items-center gap-1.5">
								<p className="font-bold truncate text-xs text-foreground">{currentSong.Title}</p>
								{currentSong.IsExplicit && <Badge variant="outline" className="text-[7px] px-0.5 py-0 border-rose-500 text-rose-500 font-bold leading-none uppercase shrink-0">E</Badge>}
							</div>
							<p className="text-[10px] text-muted-foreground truncate">{currentSong.Artist?.Name}</p>
						</div>
					</div>

					{/* Center: Controls & Seek (Desktop only) */}
					<div className="hidden md:flex flex-col items-center gap-2 w-2/4">
						<div className="flex items-center gap-5">
							<button onClick={prevTrack} className="bg-transparent border-none text-muted-foreground hover:text-foreground cursor-pointer">
								<SkipBack className="h-4 w-4" />
							</button>
							<button onClick={togglePlay} className="h-10 w-10 rounded-full bg-primary hover:bg-primary/95 text-white flex items-center justify-center cursor-pointer border-none shadow-md shadow-primary/10">
								{isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-white animate-pulse" />}
							</button>
							<button onClick={nextTrack} className="bg-transparent border-none text-muted-foreground hover:text-foreground cursor-pointer">
								<SkipForward className="h-4 w-4" />
							</button>
						</div>

						<div className="flex items-center gap-3 w-full max-w-md">
							<span className="font-mono text-[9px] text-muted-foreground/60">{formatTime(currentTime)}</span>
							<input
								type="range"
								min="0"
								max={duration || 100}
								value={currentTime}
								onChange={e => seek(Number(e.target.value))}
								className="flex-1 accent-primary bg-muted/20 h-1 rounded-lg appearance-none cursor-pointer"
							/>
							<span className="font-mono text-[9px] text-muted-foreground/60">{formatTime(duration)}</span>
						</div>
					</div>

					{/* Right: Sound options & lyrics toggle & mobile controls */}
					<div className="flex items-center justify-end gap-3 w-[30%] md:w-1/4">
						<button onClick={() => toggleLikeSong(currentSong)} className="bg-transparent border-none cursor-pointer">
							<Heart className={`h-4 w-4 ${isLikedActive ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground hover:text-foreground'}`} />
						</button>

						{/* Mobile Play/Pause Button */}
						<button
							onClick={togglePlay}
							className="md:hidden h-8 w-8 rounded-full bg-primary text-white flex items-center justify-center cursor-pointer border-none shrink-0"
						>
							{isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-white" />}
						</button>

						{/* Desktop Volume Controls */}
						<div className="hidden md:flex items-center gap-1.5">
							<Volume2 className="h-4 w-4 text-muted-foreground" />
							<input
								type="range"
								min="0"
								max="1"
								step="0.05"
								value={volume}
								onChange={e => setVolume(Number(e.target.value))}
								className="w-16 md:w-24 accent-primary bg-muted/20 h-1 rounded-lg appearance-none cursor-pointer"
							/>
						</div>
					</div>
				</footer>
			)}

			{/* Mobile Bottom Navigation Bar */}
			<nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-card/95 border-t border-border/10 backdrop-blur-md z-40 flex items-center justify-around text-muted-foreground">
				<button
					onClick={() => setActiveTab('home')}
					className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer ${activeTab === 'home' ? 'text-primary' : 'text-muted-foreground'}`}
				>
					<Home className="h-5 w-5" />
					<span className="text-[9px] font-bold uppercase tracking-wider">Home</span>
				</button>
				<button
					onClick={() => setActiveTab('search')}
					className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer ${activeTab === 'search' ? 'text-primary' : 'text-muted-foreground'}`}
				>
					<Search className="h-5 w-5" />
					<span className="text-[9px] font-bold uppercase tracking-wider">Search</span>
				</button>
				<button
					onClick={() => setActiveTab('library')}
					className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer ${activeTab === 'library' ? 'text-primary' : 'text-muted-foreground'}`}
				>
					<Library className="h-5 w-5" />
					<span className="text-[9px] font-bold uppercase tracking-wider">Library</span>
				</button>
				<button
					onClick={() => setActiveTab('settings')}
					className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer ${activeTab === 'settings' ? 'text-primary' : 'text-muted-foreground'}`}
				>
					<SlidersHorizontal className="h-5 w-5" />
					<span className="text-[9px] font-bold uppercase tracking-wider">EQ</span>
				</button>
				{currentSong && (
					<button
						onClick={() => setActiveTab('lyrics')}
						className={`flex flex-col items-center gap-1 bg-transparent border-none cursor-pointer ${activeTab === 'lyrics' ? 'text-primary' : 'text-muted-foreground'}`}
					>
						<Sparkles className="h-5 w-5" />
						<span className="text-[9px] font-bold uppercase tracking-wider">Lyrics</span>
					</button>
				)}
			</nav>
		</div>
	);
}
