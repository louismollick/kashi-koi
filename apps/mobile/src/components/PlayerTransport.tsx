import { appStore } from '@kashi-koi/core/store/appStore';
import { hasTranslations, libraryStore } from '@kashi-koi/core/store/libraryStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/constants/theme';
import { Icon } from './Icon';
import { PixelFrame } from './PixelFrame';
import { ProgressLine, time } from './PlayerBar';
import { IconButton, Label, PixelToggle, styles } from './ui';

/** The song's position, scrubbable, with both times; subscribes on its own so the controls don't re-render every tick. */
function Scrubber() {
  const position = appStore((state) => state.positionMs),
    duration = appStore((state) => state.durationMs);
  return (
    <View>
      <ProgressLine
        progress={duration ? position / duration : 0}
        total={duration}
        track={colors.line}
        onSeek={(ms) => appStore.getState().seek(ms)}
      />
      <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: 14 }]}>
        <Label pixel style={{ fontSize: 16, color: colors.dim }}>
          {time(position)}
        </Label>
        <Label pixel style={{ fontSize: 16, color: colors.dim }}>
          {time(duration)}
        </Label>
      </View>
    </View>
  );
}

/**
 * "Quiz" above its switch, so the item is no wider than the switch. Off and disabled until the song has an analysis
 * to quiz from.
 */
function QuizSwitch({ song }: { song: Song }) {
  const quizToggle = appStore((state) => state.quizToggle);
  // Re-render when the analysis or translations land, so the switch enables itself.
  libraryStore((state) => state.lyrics[song.id]);
  const disabled = !hasTranslations(song.id);
  const toggle = () => appStore.getState().setQuizToggle(!quizToggle);
  return (
    // The label toggles too; the switch stays the one accessible control.
    <Pressable accessible={false} disabled={disabled} onPress={toggle} style={{ alignItems: 'center', gap: 4 }}>
      <Label pixel style={{ fontSize: 20, color: quizToggle ? colors.text : colors.lavender }}>
        Quiz
      </Label>
      <PixelToggle disabled={disabled} label="Quiz toggle" on={quizToggle} onPress={toggle} />
    </Pressable>
  );
}

/**
 * The player's bottom: the scrubber with both times, then furigana and translations, previous, the big coral play
 * button (replay after a held quiz answer), next, and the quiz switch.
 */
export function PlayerTransport({ song }: { song: Song }) {
  const insets = useSafeAreaInsets();
  const playing = appStore((state) => state.playing && !state.clipPlayback);
  const ended = appStore((state) => !!state.answerWait);
  const loading = appStore((state) => state.loading);
  const translations = settingsStore((state) => state.showTranslations);
  const quiz = appStore((state) => state.quizToggle);
  return (
    <View style={{ paddingBottom: Math.max(insets.bottom - 4, 14) }}>
      <Scrubber />
      <View style={[styles.row, { justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 6 }]}>
        <IconButton
          plain
          name="translate"
          size={40}
          iconScale={0.65}
          color={translations && !quiz ? colors.lavender : colors.dim}
          label={translations ? 'Hide furigana and translations' : 'Show furigana and translations'}
          onPress={() => settingsStore.getState().toggleTranslations()}
        />
        <IconButton
          plain
          name="skipPrevious"
          size={44}
          iconScale={0.68}
          label="Previous song"
          onPress={() => appStore.getState().skipBack()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause' : ended ? 'Replay' : 'Play'}
          disabled={loading}
          onPress={() => (ended ? appStore.getState().replayLine() : appStore.getState().setPlaying(!playing))}
          style={({ pressed }) => ({ opacity: loading ? 0.45 : pressed ? 0.8 : 1 })}
        >
          <PixelFrame fill={colors.coral} border={colors.coralBorder} steps={3} contentStyle={{ padding: 14 }}>
            <Icon name={playing ? 'pause' : ended ? 'refresh' : 'play'} size={30} />
          </PixelFrame>
        </Pressable>
        <IconButton
          plain
          name="skipNext"
          size={44}
          iconScale={0.68}
          label="Next song"
          onPress={() => appStore.getState().nextSong()}
        />
        <QuizSwitch song={song} />
      </View>
    </View>
  );
}
