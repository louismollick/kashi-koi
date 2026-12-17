import { canExplain } from '@kashi-koi/core/analysis/breakdowns';
import { analysisRequests } from '@kashi-koi/core/analysis/fetcher';
import { useSkipTarget } from '@kashi-koi/core/data/skipTarget';
import { translationHint } from '@kashi-koi/core/japanese/translate';
import { isJapanese } from '@kashi-koi/core/japanese/text';
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors } from '@/constants/theme';
import { PixelSpinner } from '@/components/PixelSpinner';
import {
  currentSentence,
  getAlbum,
  getLineText,
  getLyrics,
  hasTranslations,
  libraryStore,
  sentenceOccurrenceAt,
  songAnalysisInfo,
} from '@kashi-koi/core/store/libraryStore';
import { isUnsynced } from '@kashi-koi/core/navidrome/lyrics';
import { appStore } from '@kashi-koi/core/store/appStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import { SpeedButton } from '@/components/SpeedButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cover } from '@/components/Cover';
import { PlayerTransport } from '@/components/PlayerTransport';
import { PixelFrame } from '@/components/PixelFrame';
import { CenteredList, LyricRow } from '@/components/Lyrics';
import { QuizColumn } from '@/components/QuizLayout';
import { SongIntro } from '@/components/SongIntro';
import { FogStrip, Koi, useSongFog } from '@/components/Fog';
import { songMenu } from '@/routes';
import type { Line } from '@kashi-koi/core/types/domain';
import { Button, IconButton, Label, PixelButton, styles } from '@/components/ui';

// Listen-mode toasts float just above Review later.
const floating = { position: 'absolute', left: 14, right: 14, bottom: '100%', marginBottom: 8 } as const;

/** Confirms a lost mark or a quiz miss going onto the review list, with a short window to undo it. */
function AddedToast({ style }: { style?: ViewStyle }) {
  return (
    <PixelFrame style={style} fill={colors.slate} contentStyle={[styles.row, { paddingLeft: 12 }]}>
      <Label style={{ flex: 1, fontSize: 13, color: colors.green }}>✓ Added to review</Label>
      <Button
        label="Undo added sentence"
        contentStyle={{ minHeight: 40, paddingHorizontal: 12, paddingVertical: 8 }}
        onPress={() => appStore.getState().undoLostMark()}
      >
        <Label pixel style={{ fontSize: 18, color: colors.cream }}>
          Undo
        </Label>
      </Button>
    </PixelFrame>
  );
}

/** How the run went, shown over the next song for a few seconds after a quiz song ends. */
function RunEndToast({ style }: { style?: ViewStyle }) {
  const runEnd = appStore((state) => state.runEnd);
  const title = libraryStore((state) => (runEnd ? state.bySong[runEnd.songId]?.title : undefined));
  // Shown for 4s after the song ended, so a card nobody saw never appears later over another song.
  const remaining = runEnd ? runEnd.at + 4000 - Date.now() : 0;
  useEffect(() => {
    if (!runEnd) return;
    const timer = setTimeout(() => appStore.getState().dismissRunEnd(), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [runEnd]);
  if (!runEnd || remaining <= 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Dismiss run summary"
      onPress={() => appStore.getState().dismissRunEnd()}
      style={style}
    >
      <PixelFrame
        fill={runEnd.perfect ? colors.maroon : colors.slate}
        border={runEnd.perfect ? colors.combo : undefined}
        contentStyle={[styles.row, { padding: 12 }]}
      >
        {runEnd.perfect && <Koi perfect size={28} />}
        <View style={{ flex: 1 }}>
          <Label
            numberOfLines={1}
            style={{ fontSize: 13, fontWeight: '700', color: runEnd.perfect ? colors.combo : colors.text }}
          >
            {runEnd.perfect ? 'Perfect' : title}
          </Label>
          <Label muted numberOfLines={1} style={{ fontSize: 13 }}>
            {runEnd.perfect && title ? `${title} · ` : ''}
            {runEnd.hits}/{runEnd.answered} right · best combo {runEnd.bestCombo}
          </Label>
        </View>
      </PixelFrame>
    </Pressable>
  );
}

/**
 * One tappable listen-mode lyric. Tap jumps to the line, except in unsynced lyrics (`seekable` false), which have no
 * line position to jump to; long press (when `explainId` is set) opens that sentence's breakdown. It takes only
 * primitives and stable objects and calls the stores itself, so the memo skips every row whose own props did not
 * change when the current line moves.
 */
const ListenRow = memo(function ListenRow({
  line,
  index,
  songId,
  current,
  furigana,
  translation,
  marked,
  explainId,
  seekable,
}: {
  line: Line;
  index: number;
  songId: string;
  current: boolean;
  furigana: boolean;
  translation?: string;
  marked: boolean;
  explainId?: string;
  seekable: boolean;
}) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole={seekable || explainId ? 'button' : 'text'}
      accessibilityLabel={seekable ? `Play line ${index + 1}` : undefined}
      onPress={seekable ? () => appStore.getState().jumpToLine(index) : undefined}
      onLongPress={
        explainId ? () => router.push({ pathname: '/breakdown', params: { songId, sentenceId: explainId } }) : undefined
      }
    >
      <LyricRow
        line={line}
        current={current}
        furigana={furigana}
        translation={translation}
        marked={marked}
        unsynced={!seekable}
      />
    </Pressable>
  );
});

/** Continue that jumps to timeline line `index`, with a bar along its bottom draining as the song reaches it. */
function SkipAhead({ songId, index }: { songId: string; index: number }) {
  const targetMs = getLyrics(songId).timeline[index]?.startMs ?? 0;
  const position = appStore((state) => state.positionMs);
  const [from] = useState(() => appStore.getState().positionMs);
  const left = Math.max(0, Math.min(1, (targetMs - position) / (targetMs - from || 1)));
  const remaining = useSharedValue(left);
  useEffect(() => {
    remaining.value = withTiming(left, { duration: 300, easing: Easing.linear });
  }, [left, remaining]);
  const fill = useAnimatedStyle(() => ({ width: `${remaining.value * 100}%` }));
  return (
    <Button
      label="Continue to the next sentence"
      style={{ flex: 1 }}
      fill={colors.coral}
      border={colors.coralBorder}
      onPress={() => appStore.getState().jumpToLine(index)}
    >
      <Label pixel style={{ fontSize: 22 }}>
        Continue
      </Label>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: 8, right: 8, bottom: 5, height: 3, backgroundColor: '#ffffff40' }}
      >
        <Animated.View style={[{ height: 3, backgroundColor: colors.cream }, fill]} />
      </View>
    </Button>
  );
}

/**
 * The song's fog map across the player, then "38% clear" and the combo: this run's live combo in gold while quizzing,
 * its best so far otherwise. While quizzing, `count` ("3 of 12") sits between them. Nothing for a song the quiz can't
 * ask about.
 */
function FogHeader({ songId, count }: { songId: string; count?: string }) {
  const { tiles, percent } = useSongFog(songId);
  const quizToggle = appStore((state) => state.quizToggle);
  const combo = appStore((state) => (state.quizToggle ? state.run.combo : state.run.bestCombo));
  if (!tiles.length) return null;
  return (
    <View>
      <FogStrip tiles={tiles} />
      <View style={[styles.row, { marginTop: 7 }]}>
        <Label pixel style={{ fontSize: 18, color: percent === 100 ? colors.green : colors.muted }}>
          {percent}% clear
        </Label>
        {count && (
          <Label pixel style={{ fontSize: 18, color: colors.dim }}>
            · {count}
          </Label>
        )}
        {(quizToggle || combo > 0) && (
          <Label pixel style={{ marginLeft: 'auto', fontSize: 18, color: quizToggle ? colors.combo : colors.muted }}>
            {quizToggle ? `Combo ${combo}` : `Best combo ${combo}`}
          </Label>
        )}
      </View>
    </View>
  );
}

/**
 * The player sheet: header (close, the song, speed, menu), the fog map, lyrics or the quiz, then the transport with
 * the quiz switch. Listen and quiz mode share it.
 */
export default function PlayerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const songId = appStore((state) => state.songId);
  const song = libraryStore((state) => (songId ? state.bySong[songId] : undefined));
  const lineIndex = appStore((state) => state.lineIndex);
  libraryStore((state) => state.translationSongIds.has(songId ?? ''));
  libraryStore((state) => state.translationStatus);
  const showTranslations = settingsStore((state) => state.showTranslations);
  const useAnalysis = settingsStore((state) => !state.lineByLineSongIds.includes(songId ?? ''));
  const quizToggle = appStore((state) => state.quizToggle);
  const answerWait = appStore((state) => state.answerWait);
  const run = appStore((state) => state.run);
  const reviewList = appStore((state) => state.reviewList);
  const addedId = appStore((state) => state.addedId);
  const addedExpiresAt = appStore((state) => state.addedExpiresAt);
  const runEnd = appStore((state) => state.runEnd);
  const lyrics = libraryStore((state) => state.lyrics[songId ?? '']);
  const timeline = lyrics?.timeline ?? [];
  const lines = useMemo(
    () => lyrics?.timeline.map((occurrence) => lyrics.lines.find((line) => line.id === occurrence.lineId)!) ?? [],
    [lyrics],
  );
  // The sentence each line belongs to, if any.
  const sentenceAt = useMemo(
    () =>
      lyrics?.timeline.map((_, index) =>
        lyrics.sentenceTimeline.find((item) => item.start <= index && item.end >= index),
      ) ?? [],
    [lyrics],
  );
  const seekable = !isUnsynced(timeline, (song?.duration ?? 0) * 1000);
  const translationsReady =
    hasTranslations(songId) &&
    (quizToggle || useAnalysis || lines.every((line) => !isJapanese(getLineText(line)) || !!line.translation));
  const loading = appStore((state) => state.loading);
  const playbackError = appStore((state) => state.playbackError);
  const request = analysisRequests((requests) => requests[songId ?? '']);
  const sentences = lyrics?.sentenceTimeline ?? [];
  // While the quiz holds a sentence, it stays current even if playback has moved past its last line.
  const occurrence = answerWait?.occurrence ?? sentenceOccurrenceAt(songId, lineIndex);
  const current = occurrence ? currentSentence(songId, occurrence.start) : undefined;
  const sentenceId = current?.sentence.id;
  const info = songAnalysisInfo(songId);
  const beforeLyrics = lineIndex < (sentences[0]?.start ?? 0);
  const selectedAnswer = sentenceId ? (run.answers[sentenceId]?.choice ?? null) : null;
  const showToast = addedId !== null && addedExpiresAt !== null && Date.now() < addedExpiresAt;
  const inReview = !!sentenceId && reviewList.some((item) => item.sentenceId === sentenceId);
  const canAdd = !!sentenceId && !inReview;
  const reviewed = new Set(reviewList.filter((item) => item.songId === songId).map((item) => item.sentenceId));
  // Breakdowns explain song analysis sentences, so they follow the listen-mode translation source.
  const explainable = !!songId && canExplain(songId) && (quizToggle || useAnalysis);
  // Nothing left to answer: the sentence on screen is answered (or timed out) or has no quiz, or no sentence is
  // playing at all.
  const settled =
    quizToggle &&
    !answerWait &&
    !(runEnd && beforeLyrics) &&
    (!current?.sentence.translation || (!!sentenceId && !!run.answers[sentenceId]));
  const skipTo = useSkipTarget(songId, settled);
  const explain = (id: string) => songId && router.push({ pathname: '/breakdown', params: { songId, sentenceId: id } });

  useEffect(() => {
    if (!addedId || addedExpiresAt === null) return;
    const timer = setTimeout(() => appStore.getState().dismissToast(), Math.max(0, addedExpiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [addedId, addedExpiresAt]);

  if (!song)
    return (
      <View style={[styles.page, { paddingTop: insets.top }]}>
        <View style={{ paddingHorizontal: 14 }}>
          <IconButton plain name="down" size={36} iconScale={0.72} label="Close" onPress={() => router.back()} />
        </View>
        <Label style={{ padding: 16, color: colors.dim }}>No song playing</Label>
      </View>
    );
  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <View style={[styles.row, { paddingHorizontal: 14, paddingTop: 2, paddingBottom: 12 }]}>
        <IconButton plain name="down" size={36} iconScale={0.72} label="Close" onPress={() => router.back()} />
        {/* The song opens the full player: Up next and autoplay. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Up next after ${song.title}`}
          onPress={() => router.push('/full-player')}
          style={({ pressed }) => [styles.row, { flex: 1, minWidth: 0, opacity: pressed ? 0.7 : 1 }]}
        >
          <Cover song={getAlbum(song.albumId) ?? song} size={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Label numberOfLines={1} style={{ fontSize: 17, lineHeight: 22 }}>
              {song.title}
            </Label>
            <Label numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: colors.dim }}>
              {song.artist}
            </Label>
          </View>
        </Pressable>
        <SpeedButton />
        <IconButton
          plain
          name="more"
          size={36}
          iconScale={0.62}
          label="Song menu"
          onPress={() => router.push(songMenu(song.id))}
        />
      </View>
      <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
        <FogHeader
          songId={song.id}
          count={quizToggle && occurrence ? `${sentences.indexOf(occurrence) + 1} of ${sentences.length}` : undefined}
        />
      </View>
      {request ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Song info"
          onPress={() => router.push(songMenu(song.id))}
          style={[styles.row, { paddingHorizontal: 16, minHeight: 40 }]}
        >
          {request.status === 'failed' ? (
            <Label numberOfLines={1} style={{ flex: 1, color: colors.red }}>
              Analysis failed
            </Label>
          ) : (
            <>
              <PixelSpinner color={colors.lavender} />
              <Label muted style={{ flex: 1 }}>
                {request.status === 'running' ? 'Analyzing song' : 'Analysis queued'}
              </Label>
            </>
          )}
        </Pressable>
      ) : (
        lines.length > 0 &&
        !translationsReady && (
          <Label muted style={{ paddingHorizontal: 16, paddingVertical: 10 }}>
            {translationHint(song.id)}
          </Label>
        )
      )}
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <PixelSpinner color={colors.coral} accessibilityLabel="Loading song" />
        </View>
      ) : quizToggle ? (
        <QuizColumn
          lines={current?.lines ?? (beforeLyrics || !lines[lineIndex] ? undefined : [lines[lineIndex]])}
          current={answerWait || !occurrence ? -1 : lineIndex - occurrence.start}
          intro={beforeLyrics ? info : undefined}
          runEnd={beforeLyrics ? (runEnd ?? undefined) : undefined}
          onReplay={runEnd && runEnd.songId !== songId ? () => appStore.getState().replayRunEnd() : undefined}
          until={answerWait?.until}
          combo={run.combo}
          nice={!!sentenceId && run.answers[sentenceId]?.correct === true}
          choices={sentenceId ? (run.choices[sentenceId] ?? []) : []}
          selected={selectedAnswer}
          onAnswer={(choice) => appStore.getState().answer(choice)}
          onExplain={explainable && sentenceId ? () => explain(sentenceId) : undefined}
          onContinue={answerWait ? () => appStore.getState().continueAfterAnswer() : undefined}
          toast={showToast ? <AddedToast /> : runEnd && !beforeLyrics ? <RunEndToast /> : undefined}
          skip={skipTo === undefined ? undefined : <SkipAhead key={skipTo} songId={song.id} index={skipTo} />}
          plain
        />
      ) : !lines.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <Label muted>No lyrics for this song</Label>
        </View>
      ) : (
        <>
          <View style={{ flex: 1 }}>
            <CenteredList
              index={lineIndex}
              gapBefore={(index) => (useAnalysis && sentenceAt[index] && sentenceAt[index].start < index ? 4 : 18)}
              header={showTranslations && useAnalysis && info ? <SongIntro info={info} /> : undefined}
            >
              {lines.map((line, index) => {
                const sentence = sentenceAt[index];
                // iOS translations stay on each line; analyzed translations follow the whole sentence.
                const isCurrent = useAnalysis && sentence && occurrence ? sentence === occurrence : index === lineIndex;
                const translation =
                  !showTranslations || !isCurrent
                    ? undefined
                    : !useAnalysis
                      ? line.translation
                      : sentence
                        ? sentence.end === index
                          ? lyrics?.sentences.find((item) => item.id === sentence.sentenceId)?.translation
                          : undefined
                        : (timeline[index]?.translation ?? line.translation);
                return (
                  <ListenRow
                    key={`${index}:${line.id}`}
                    line={line}
                    index={index}
                    songId={song.id}
                    current={isCurrent}
                    furigana={showTranslations}
                    translation={translation}
                    marked={!!sentence && reviewed.has(sentence.sentenceId)}
                    explainId={explainable && sentence ? sentence.sentenceId : undefined}
                    seekable={seekable}
                  />
                );
              })}
            </CenteredList>
          </View>
          <View style={[styles.row, { gap: 8, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 12 }]}>
            {showToast ? <AddedToast style={floating} /> : <RunEndToast style={floating} />}
            {explainable && sentenceId && (
              <PixelButton size={22} grow={1} label="Explain this sentence" onPress={() => explain(sentenceId)}>
                Explain
              </PixelButton>
            )}
            {(canAdd || inReview) && (
              <PixelButton
                size={22}
                grow={2}
                on={canAdd}
                label={inReview ? 'In review' : 'Review this sentence later'}
                onPress={() => {
                  if (canAdd) appStore.getState().addLostMark();
                }}
              >
                {inReview ? 'In review' : 'Review later'}
              </PixelButton>
            )}
          </View>
        </>
      )}
      {playbackError && <Label style={{ color: colors.red, paddingHorizontal: 16 }}>{playbackError}</Label>}
      <PlayerTransport song={song} />
    </View>
  );
}
