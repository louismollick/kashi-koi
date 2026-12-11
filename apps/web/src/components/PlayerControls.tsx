import { appStore } from '@kashi-koi/core/store/appStore';
import { hasTranslations, libraryStore } from '@kashi-koi/core/store/libraryStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { openMenuFrom } from '@/lib/songMenu';
import { IconButton, Label, PixelToggle } from './ui';

/** Shown wherever a song has no translations: web has no on-device translation, only song analyses. */
export const noAnalysis = 'No song analysis yet';

/** "Quiz" and its switch. Off and disabled until the song has an analysis to quiz from. */
export function QuizSwitch({ song }: { song: Song }) {
  const quizToggle = appStore((state) => state.quizToggle);
  // Re-render when the analysis lands, so the switch enables itself.
  libraryStore((state) => state.lyrics[song.id]);
  const quizzable = hasTranslations(song.id);
  // A <label> around the switch makes clicking "Quiz" toggle it too.
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is PixelToggle's switch button.
    <label className="flex cursor-pointer items-center gap-2" title="Quiz mode (Q)">
      <Label pixel className="text-[20px]" style={{ color: quizToggle ? colors.text : colors.lavender }}>
        Quiz
      </Label>
      <PixelToggle
        disabled={!quizzable}
        label={quizzable ? 'Quiz toggle' : `Quiz toggle, ${noAnalysis.toLowerCase()}`}
        on={quizToggle}
        onPress={() => appStore.getState().setQuizToggle(!quizToggle)}
      />
    </label>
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
