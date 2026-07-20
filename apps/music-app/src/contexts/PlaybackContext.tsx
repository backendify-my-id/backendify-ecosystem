'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import Hls from 'hls.js';

interface Song {
	ID: string;
	Title: string;
	AudioURL: string;
	DurationSeconds: number;
	IsExplicit: boolean;
	LyricsJSON?: string;
	Artist?: { Name: string };
	Album?: { Title: string; CoverURL: string };
}

interface PlaybackContextType {
	currentSong: Song | null;
	isPlaying: boolean;
	volume: number;
	currentTime: number;
	duration: number;
	queue: Song[];
	history: Song[];
	crossfade: boolean;
	equalizer: { bass: number; mid: number; treble: number };
	quality: 'data-saver' | 'normal' | 'high';
	setQuality: (q: 'data-saver' | 'normal' | 'high') => void;
	playSong: (song: Song) => void;
	togglePlay: () => void;
	setVolume: (v: number) => void;
	seek: (time: number) => void;
	nextTrack: () => void;
	prevTrack: () => void;
	addToQueue: (song: Song) => void;
	setCrossfade: (cf: boolean) => void;
	updateEqualizer: (band: 'bass' | 'mid' | 'treble', val: number) => void;
}

const PlaybackContext = createContext<PlaybackContextType | undefined>(undefined);

export function PlaybackProvider({ children }: { children: React.ReactNode }) {
	const [currentSong, setCurrentSong] = useState<Song | null>(null);
	const [isPlaying, setIsPlaying] = useState(false);
	const [volume, setVolumeState] = useState(0.8);
	const [currentTime, setCurrentTime] = useState(0);
	const [duration, setDuration] = useState(0);
	const [queue, setQueue] = useState<Song[]>([]);
	const [history, setHistory] = useState<Song[]>([]);
	const [crossfade, setCrossfade] = useState(false);
	const [quality, setQuality] = useState<'data-saver' | 'normal' | 'high'>('normal');
	const [equalizer, setEqualizer] = useState({ bass: 0, mid: 0, treble: 0 });

	const audioRef = useRef<HTMLAudioElement | null>(null);
	const hlsRef = useRef<Hls | null>(null);
	
	// Web Audio API refs for EQ & Crossfade
	const audioCtxRef = useRef<AudioContext | null>(null);
	const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
	const bassFilterRef = useRef<BiquadFilterNode | null>(null);
	const midFilterRef = useRef<BiquadFilterNode | null>(null);
	const trebleFilterRef = useRef<BiquadFilterNode | null>(null);

	// Setup Audio Context on first play
	const initWebAudio = () => {
		if (audioCtxRef.current || !audioRef.current) return;
		try {
			const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
			const ctx = new AudioContextClass();
			audioCtxRef.current = ctx;

			const source = ctx.createMediaElementSource(audioRef.current);
			sourceRef.current = source;

			// Bass Filter
			const bass = ctx.createBiquadFilter();
			bass.type = 'lowshelf';
			bass.frequency.value = 200;
			bass.gain.value = equalizer.bass;
			bassFilterRef.current = bass;

			// Mid Filter
			const mid = ctx.createBiquadFilter();
			mid.type = 'peaking';
			mid.Q.value = 1.0;
			mid.frequency.value = 1000;
			mid.gain.value = equalizer.mid;
			midFilterRef.current = mid;

			// Treble Filter
			const treble = ctx.createBiquadFilter();
			treble.type = 'highshelf';
			treble.frequency.value = 3000;
			treble.gain.value = equalizer.treble;
			trebleFilterRef.current = treble;

			// Connect chain: Source -> Bass -> Mid -> Treble -> Destination
			source.connect(bass);
			bass.connect(mid);
			mid.connect(treble);
			treble.connect(ctx.destination);
		} catch (e) {
			console.warn('Web Audio API EQ chain initialization failed:', e);
		}
	};

	// Trigger Audio initialization
	useEffect(() => {
		const audio = new Audio();
		audio.crossOrigin = 'anonymous';
		audioRef.current = audio;

		const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
		const handleDurationChange = () => setDuration(audio.duration || 0);
		const handleEnded = () => {
			nextTrack();
		};

		audio.addEventListener('timeupdate', handleTimeUpdate);
		audio.addEventListener('durationchange', handleDurationChange);
		audio.addEventListener('ended', handleEnded);

		return () => {
			audio.removeEventListener('timeupdate', handleTimeUpdate);
			audio.removeEventListener('durationchange', handleDurationChange);
			audio.removeEventListener('ended', handleEnded);
			audio.pause();
			if (hlsRef.current) hlsRef.current.destroy();
		};
	}, [queue, currentSong]);

	// Sync Equalizer settings
	useEffect(() => {
		if (bassFilterRef.current) bassFilterRef.current.gain.value = equalizer.bass;
		if (midFilterRef.current) midFilterRef.current.gain.value = equalizer.mid;
		if (trebleFilterRef.current) trebleFilterRef.current.gain.value = equalizer.treble;
	}, [equalizer]);

	const playSong = async (song: Song) => {
		if (!audioRef.current) return;

		// Initialize Web Audio API elements securely on user interaction
		initWebAudio();
		if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
			await audioCtxRef.current.resume();
		}

		setCurrentSong(song);
		setIsPlaying(true);

		// Record playback history to DB
		const token = localStorage.getItem('token');
		if (token) {
			fetch(`http://localhost:8601/api/music/history/${song.ID}`, {
				method: 'POST',
				headers: { 'Authorization': `Bearer ${token}` }
			}).catch(() => {});
		}

		// Reset time/duration display
		setCurrentTime(0);
		setDuration(0);

		// HLS Adaptive Bitrate Streaming
		if (song.AudioURL.endsWith('.m3u8')) {
			if (hlsRef.current) {
				hlsRef.current.destroy();
			}
			const hls = new Hls({
				maxBufferLength: 10,
				capLevelToPlayerSize: true
			});
			hlsRef.current = hls;
			hls.loadSource(song.AudioURL);
			hls.attachMedia(audioRef.current);

			hls.on(Hls.Events.MANIFEST_PARSED, () => {
				audioRef.current?.play().catch(() => setIsPlaying(false));
			});
		} else {
			// Normal raw file streaming fallback
			if (hlsRef.current) {
				hlsRef.current.destroy();
				hlsRef.current = null;
			}
			audioRef.current.src = song.AudioURL;
			audioRef.current.play().catch(() => setIsPlaying(false));
		}
	};

	const togglePlay = () => {
		if (!audioRef.current || !currentSong) return;

		if (isPlaying) {
			audioRef.current.pause();
			setIsPlaying(false);
		} else {
			audioRef.current.play().catch(() => setIsPlaying(false));
			setIsPlaying(true);
		}
	};

	const setVolume = (v: number) => {
		setVolumeState(v);
		if (audioRef.current) audioRef.current.volume = v;
	};

	const seek = (time: number) => {
		if (audioRef.current) {
			audioRef.current.currentTime = time;
			setCurrentTime(time);
		}
	};

	const nextTrack = () => {
		if (queue.length > 0) {
			const next = queue[0];
			setQueue(queue.slice(1));
			if (currentSong) setHistory([currentSong, ...history]);
			playSong(next);
		} else {
			setIsPlaying(false);
		}
	};

	const prevTrack = () => {
		if (history.length > 0) {
			const prev = history[0];
			setHistory(history.slice(1));
			if (currentSong) setQueue([currentSong, ...queue]);
			playSong(prev);
		}
	};

	const addToQueue = (song: Song) => {
		setQueue([...queue, song]);
	};

	const updateEqualizer = (band: 'bass' | 'mid' | 'treble', val: number) => {
		setEqualizer(prev => ({ ...prev, [band]: val }));
	};

	return (
		<PlaybackContext.Provider
			value={{
				currentSong,
				isPlaying,
				volume,
				currentTime,
				duration,
				queue,
				history,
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
				updateEqualizer,
			}}
		>
			{children}
		</PlaybackContext.Provider>
	);
}

export function usePlayback() {
	const context = useContext(PlaybackContext);
	if (context === undefined) {
		throw new Error('usePlayback must be used within a PlaybackProvider');
	}
	return context;
}
