import type { Quiz } from '@kashi-koi/shared/analysis';
import type { SongLanguage } from '../lyrics/language';

export type { Decoy, Quiz } from '@kashi-koi/shared/analysis';
export type FogTile = 'fog' | 'half' | 'clear' | 'red';
export type LineFog = { state: 'half'; run: string } | { state: 'clear' } | { state: 'red' };
/** A finished quiz song's summary; `at` is when it ended, so the card expires even if it was never on screen. */
export type RunEnd = {
  songId: string;
  hits: number;
  answered: number;
  bestCombo: number;
  perfect: boolean;
  at: number;
};
export type Combo = number;
export type Line = { id: string; segments: { text: string; reading?: string }[]; translation?: string };
export type Occurrence = { lineId: string; startMs: number; endMs: number; translation?: string };
export type Sentence = { id: string; lineIds: string[]; translation?: string; quiz?: Quiz | null };
export type Choice = { text: string; parts: { text: string; marked: boolean }[]; correct: boolean; reason?: string };
export type SentenceOccurrence = { sentenceId: string; start: number; end: number };
export type SongLyrics = {
  songId: string;
  fingerprint: string;
  lines: Line[];
  timeline: Occurrence[];
  /** Some line has Japanese text. Derived with the sentences, so visibility checks stay O(1). */
  hasJapanese: boolean;
  /** The Library's language for the song, guessed from its lines' scripts. Derived with `hasJapanese`. */
  language: SongLanguage;
  sentences: Sentence[];
  sentenceTimeline: SentenceOccurrence[];
  analysis?: {
    title: string;
    about: string;
  };
};
export type LyricsStatus = 'unchecked' | 'synced' | 'none' | 'error';
export type Song = {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId: string;
  track?: number;
  disc?: number;
  year?: number;
  duration: number;
  suffix?: string;
  coverArt?: string;
  played?: number;
  /** Plays Navidrome counted for this user, plus plays recorded here since the last sync. */
  playCount?: number;
  /** Genre tags from the server, missing until the next sync for libraries saved before they existed. */
  genres?: string[];
  /** Beats per minute from the file's BPM tag. Missing when untagged or until the next sync. */
  bpm?: number;
  /** Lowercase mood labels from the file's MOOD tag (`energetic`, `chill`...), feeding Home's mood mixes. */
  moods?: string[];
  /**
   * Navidrome's "recently added" time, epoch ms: the scan date by default on 0.65+ (`RecentlyAddedBy`), the file's
   * creation date on older servers. Missing until the next sync for libraries saved before it existed.
   */
  created?: number;
  lyricsStatus: LyricsStatus;
};
export type Album = {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  year?: number;
  coverArt?: string;
  songCount: number;
};
export type Artist = { id: string; name: string; coverArt?: string };
/** A Navidrome playlist, read-only. Its songs may repeat and may include songs no longer in the library. */
export type Playlist = { id: string; name: string; songIds: string[]; coverArt?: string };
type ReviewSentence = { id: string; songId: string; sentenceId: string };
export type NewSentence = ReviewSentence & { kind: 'new' };
export type DueSentence = ReviewSentence & { kind: 'due'; misses: number };
export type LaterSentence = ReviewSentence & { kind: 'later'; step: number; dueAt: number };
export type ReviewList = (NewSentence | DueSentence | LaterSentence)[];
export type ClipReview = {
  id: string;
  ids: string[];
  index: number;
  answers: Record<string, { choice: string; correct: boolean }>;
  choices: Record<string, Choice[]>;
  combo: Combo;
};
/** Each sentence keeps its first answer until the next run; null marks an unanswered miss. */
export type Run = {
  id: string;
  choices: Record<string, Choice[]>;
  answers: Record<string, { choice: string | null; correct: boolean }>;
  combo: Combo;
  bestCombo: Combo;
  perfect: boolean;
};
