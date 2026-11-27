import { AudioTrack } from '../types/game';

/**
 * Local soundtrack playlist stored in public/audio/.
 * Drop custom English vocal .mp3 files into public/audio/ with matching names
 * (track-01.mp3 .. track-04.mp3) and they will be served and cached offline automatically.
 */
export const AUDIO_TRACKS: AudioTrack[] = [
  {
    id: 'track-01',
    title: 'Midnight Redline',
    artist: 'Apex Sessions · English Vocal Mix',
    url: '/audio/track-01.mp3',
    bpm: 128,
  },
  {
    id: 'track-02',
    title: 'Touge Horizon',
    artist: 'Skyline Pulse · English Vocal Mix',
    url: '/audio/track-02.mp3',
    bpm: 136,
  },
  {
    id: 'track-03',
    title: 'Interceptor Pursuit',
    artist: 'Nightshift Drive · English Vocal Mix',
    url: '/audio/track-03.mp3',
    bpm: 142,
  },
  {
    id: 'track-04',
    title: 'Coastal Overdrive',
    artist: 'Sunset Velocity · English Vocal Mix',
    url: '/audio/track-04.mp3',
    bpm: 124,
  },
];
