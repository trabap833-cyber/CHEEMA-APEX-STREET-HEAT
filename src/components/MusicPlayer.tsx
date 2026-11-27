import React, { useEffect, useRef, useState } from 'react';
import { Music, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { AUDIO_TRACKS } from '../data/audioTracks';

interface MusicPlayerProps {
  compact?: boolean;
}

export const MusicPlayer: React.FC<MusicPlayerProps> = ({ compact = false }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isPlayingRef = useRef(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const currentTrack = AUDIO_TRACKS[trackIndex] || AUDIO_TRACKS[0];

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume;
    audio.muted = isMuted;
    audioRef.current = audio;

    const handleEnded = () => {
      setTrackIndex((prev) => (prev + 1) % AUDIO_TRACKS.length);
    };

    const handleTimeUpdate = () => {
      if (audio.duration > 0 && Number.isFinite(audio.duration)) {
        setProgress((audio.currentTime / audio.duration) * 100);
      }
    };

    const handleError = () => {
      setErrorMsg('Audio unavailable — drop MP3 in public/audio/');
      setIsPlaying(false);
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('error', handleError);

    return () => {
      audio.pause();
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('error', handleError);
      audio.src = '';
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setErrorMsg(null);
    setProgress(0);
    audio.src = currentTrack.url;
    audio.load();
    if (isPlayingRef.current) {
      audio.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [trackIndex, currentTrack.url]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isMuted;
  }, [volume, isMuted]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      setErrorMsg(null);
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setErrorMsg('Tap play again to start audio');
          setIsPlaying(false);
        });
    }
  };

  const handleNext = () => {
    setTrackIndex((prev) => (prev + 1) % AUDIO_TRACKS.length);
  };

  const handlePrev = () => {
    setTrackIndex((prev) => (prev - 1 + AUDIO_TRACKS.length) % AUDIO_TRACKS.length);
  };

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0d111a]/90 px-2.5 py-1.5 text-xs text-slate-200">
        <button
          type="button"
          onClick={handlePrev}
          className="p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Previous track"
        >
          <SkipBack className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={togglePlay}
          className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer shrink-0"
          aria-label={isPlaying ? 'Pause music' : 'Play music'}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={handleNext}
          className="p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Next track"
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
        <div className="hidden sm:flex flex-col min-w-[100px] max-w-[140px] px-1">
          <span className="truncate font-medium text-slate-100 leading-tight">{currentTrack.title}</span>
          <span className="truncate text-[10px] text-slate-400 leading-tight">
            {errorMsg || `${currentTrack.bpm} BPM`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsMuted((m) => !m)}
          className="p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label={isMuted ? 'Unmute music' : 'Mute music'}
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d111a]/95 px-4 py-2.5 text-slate-100">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400 border border-amber-500/25">
          <Music className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white truncate">{currentTrack.title}</div>
          <div className="text-xs text-slate-400 truncate">
            {errorMsg ? (
              <span className="text-amber-400">{errorMsg}</span>
            ) : (
              `${currentTrack.artist} · ${trackIndex + 1}/${AUDIO_TRACKS.length}`
            )}
          </div>
          <div className="mt-1 h-1 w-36 sm:w-44 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-amber-500 transition-[width] duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handlePrev}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="Previous track"
        >
          <SkipBack className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={togglePlay}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
          aria-label={isPlaying ? 'Pause music' : 'Play music'}
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>
        <button
          type="button"
          onClick={handleNext}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="Next track"
        >
          <SkipForward className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 pl-2 border-l border-white/10">
          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
            aria-label={isMuted ? 'Unmute music' : 'Mute music'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              setVolume(v);
              if (v > 0 && isMuted) setIsMuted(false);
            }}
            aria-label="Music volume"
            className="w-16 sm:w-20 accent-amber-500 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
