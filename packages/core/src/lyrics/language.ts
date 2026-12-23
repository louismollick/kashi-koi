/** The languages a song can be sung in, judged from a song's lyrics text. */
export const songLanguages = ['ja', 'en', 'ko', 'zh', 'other'] as const;
export type SongLanguage = (typeof songLanguages)[number];
export const songLanguageLabels: Record<SongLanguage, string> = {
  ja: 'Japanese',
  en: 'English',
  ko: 'Korean',
  zh: 'Chinese',
  other: 'Other',
};
/** What the Library's language menu can pick: songs with synced lyrics in one language, or songs without any. */
export type LibraryLanguage = SongLanguage | 'none';
/** The Library's language menu, with '' for All songs. Fixed, so a search never hides an option. */
export const languageOptions: { value: LibraryLanguage | ''; label: string }[] = [
  { value: '', label: 'All songs' },
  ...songLanguages.map((value) => ({ value, label: songLanguageLabels[value] })),
  { value: 'none', label: 'No lyrics' },
];

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/**
 * Guess a song's language from the scripts in its lyrics. Navidrome reports `xxx` for most lyrics, so the text is the
 * only signal that works offline for every song. Any kana makes it Japanese (unless Hangul outweighs it), so an
 * English song with a Japanese verse counts as Japanese, the same songs the quiz can use. Kanji without kana reads as
 * Chinese. Lyrics mostly in Latin letters read as English, which also catches romaji and other Latin-script
 * languages; mostly another script (Thai, Cyrillic) reads as Other.
 */
export function detectSongLanguage(text: string): SongLanguage {
  const kana = count(text, /[\p{Script=Hiragana}\p{Script=Katakana}]/gu),
    hangul = count(text, /\p{Script=Hangul}/gu);
  if (kana > 0 && kana >= hangul) return 'ja';
  if (hangul > 0) return 'ko';
  if (/\p{Script=Han}/u.test(text)) return 'zh';
  const latin = count(text, /\p{Script=Latin}/gu);
  return latin > 0 && latin * 2 >= count(text, /\p{L}/gu) ? 'en' : 'other';
}
