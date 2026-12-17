import { appStore } from '@kashi-koi/core/store/appStore';
import { hasTranslations, libraryStore } from '@kashi-koi/core/store/libraryStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { openMenuFrom } from '@/lib/songMenu';
import { IconButton, Label, PixelToggle } from './ui';

/** Shown wherever a song has no translations: web has no on-device translation, only song analyses. */
export const noAnalysis = 'No song analysis yet';

/**
 * "Quiz" and its switch. Off and disabled until the song has an analysis to quiz from. On the phone the word sits above
 * the switch, so the item is no wider than the switch. `compactBelow` is the desktop bar: the word sits beside the
 * switch, which keeps the switch level with the bar's icons, and inside a narrow `@container` (under 580px, the
 * desktop transport in a small window, where the song times also hide) the switch goes and the word itself is the
 * toggle: lavender when off, gold when on.
 */
export function QuizSwitch({ song, compactBelow = false }: { song: Song; compactBelow?: boolean }) {
  const quizToggle = appStore((state) => state.quizToggle);
  // Re-render when the analysis lands, so the switch enables itself.
  libraryStore((state) => state.lyrics[song.id]);
  const quizzable = hasTranslations(song.id);
  const label = quizzable ? 'Quiz toggle' : `Quiz toggle, ${noAnalysis.toLowerCase()}`;
  const toggle = () => appStore.getState().setQuizToggle(!quizToggle);
  // A <label> around the switch makes clicking "Quiz" toggle it too.
  const full = (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is PixelToggle's switch button.
    <label
      className={
        compactBelow
          ? 'flex cursor-pointer items-center gap-2 @max-[580px]:hidden'
          : 'flex cursor-pointer flex-col items-center gap-1'
      }
      title="Quiz mode (Q)"
    >
      <Label pixel className="text-[20px]" style={{ color: quizToggle ? colors.text : colors.lavender }}>
        Quiz
      </Label>
      <PixelToggle disabled={!quizzable} label={label} on={quizToggle} onPress={toggle} />
    </label>
  );
  if (!compactBelow) return full;
  return (
    <>
      {full}
      <button
        type="button"
        role="switch"
        aria-checked={quizToggle}
        aria-label={label}
        title="Quiz mode (Q)"
        disabled={!quizzable}
        onClick={toggle}
        className="hidden shrink-0 transition-[filter] enabled:hover:brightness-125 disabled:opacity-45 @max-[580px]:block"
      >
        <Label pixel className="text-[20px]" style={{ color: quizToggle ? colors.combo : colors.lavender }}>
          Quiz
        </Label>
      </button>
    </>
  );
}

/** The song menu button; the menu anchors to it. `plain` drops the frame, as in the player headers. */
export function SongMenuButton({ song, size = 44, plain = false }: { song: Song; size?: number; plain?: boolean }) {
  return (
    <IconButton
      name="more"
      label="Song menu"
      size={plain ? 36 : size}
      iconScale={plain ? 0.62 : undefined}
      plain={plain}
      onPress={(event) => openMenuFrom(event.currentTarget, { kind: 'song', id: song.id })}
    />
  );
}
