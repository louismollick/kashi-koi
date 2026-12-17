import { canExplain } from '@kashi-koi/core/analysis/breakdowns';
import { analysisRequests } from '@kashi-koi/core/analysis/fetcher';
import { useSkipTarget } from '@kashi-koi/core/data/skipTarget';
import { isUnsynced } from '@kashi-koi/core/navidrome/lyrics';
import { appStore } from '@kashi-koi/core/store/appStore';
import {
  currentSentence,
  getAlbum,
  getLyrics,
  hasTranslations,
  libraryStore,
  sentenceOccurrenceAt,
  songAnalysisInfo,
} from '@kashi-koi/core/store/libraryStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import type { Line, Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { memo, type ReactNode, useEffect, useMemo, useState } from 'react';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import { openBreakdown, queueStore, toggleQueue } from '@/lib/panels';
import { openMenuFrom } from '@/lib/songMenu';
import { Cover } from './Cover';
import { FogStrip, useSongFog } from './Fog';
import { harborArt } from './Harbor';
import { CenteredList, LyricRow } from './Lyrics';
import { Mascot } from './Mascot';
import { PixelSpinner } from './PixelSpinner';
import { noAnalysis, SongMenuButton } from './PlayerControls';
import { AddedToast, RunEndToast } from './PlayerToasts';
import { PhoneTransport } from './PlayerTransport';
import { QuizColumn } from './QuizLayout';
import { SongIntro } from './SongIntro';
import { SpeedButton } from './SpeedButton';
import { UpNext } from './UpNext';
import { Button, IconButton, Label, PixelButton } from './ui';

/**
 * One listen-mode lyric; a click jumps to the line. Unsynced lyrics (`seekable` false) render as plain text, since
 * there is no line position to jump to. Takes only primitives so the memo skips untouched rows.
 */
const ListenRow = memo(function ListenRow({
  line,
  index,
  current,
  furigana,
  translation,
  marked,
  seekable,
}: {
  line: Line;
  index: number;
  current: boolean;
  furigana: boolean;
  translation?: string;
  marked: boolean;
  seekable: boolean;
}) {
  const row = (
    <LyricRow
      line={line}
      current={current}
      furigana={furigana}
      translation={translation}
      marked={marked}
      unsynced={!seekable}
    />
  );
  if (!seekable) return row;
  return (
    <button
      type="button"
      aria-label={`Play line ${index + 1}`}
      onClick={() => appStore.getState().jumpToLine(index)}
      className="block w-full text-left transition-[filter] hover:brightness-125"
    >
      {row}
    </button>
  );
});

/** Continue that jumps to timeline line `index`, with a bar along its bottom draining as the song reaches it. */
function SkipAhead({ songId, index }: { songId: string; index: number }) {
  const targetMs = getLyrics(songId).timeline[index]?.startMs ?? 0;
  const position = appStore((state) => state.positionMs);
  const [from] = useState(() => appStore.getState().positionMs);
  const left = Math.max(0, Math.min(1, (targetMs - position) / (targetMs - from || 1)));
  return (
    <Button
      label="Continue to the next sentence"
      className="flex-1"
      fill={colors.coral}
      border={colors.coralBorder}
      contentClassName="relative"
      onPress={() => appStore.getState().jumpToLine(index)}
    >
      <Label pixel className="text-[22px]">
        Continue
      </Label>
      <span aria-hidden className="absolute inset-x-2 bottom-[5px] h-[3px] bg-[#ffffff40]">
        <span
          className="block h-full origin-left bg-cream transition-transform duration-300 ease-linear"
          style={{ transform: `scaleX(${left})` }}
        />
      </span>
    </Button>
  );
}

/**
 * ListenMode and QuizMode share one body: analysis status, lyrics or the quiz column, and the playback error. On the
 * desktop both modes sit under the same harbor strip (quiz mode's own stage is that strip too), and the sentence count
 * tags the quiz's dialogue box.
 */
function PlayerBody({ song }: { song: Song }) {
  const songId = song.id;
  const count = useSentenceCount(songId);
  const lineIndex = appStore((state) => state.lineIndex);
  const showTranslations = settingsStore((state) => state.showTranslations);
  const quizToggle = appStore((state) => state.quizToggle);
  const answerWait = appStore((state) => state.answerWait);
  const run = appStore((state) => state.run);
  const reviewList = appStore((state) => state.reviewList);
  const addedId = appStore((state) => state.addedId);
  const addedExpiresAt = appStore((state) => state.addedExpiresAt);
  const runEnd = appStore((state) => state.runEnd);
  const loading = appStore((state) => state.loading);
  const playbackError = appStore((state) => state.playbackError);
  const lyrics = libraryStore((state) => state.lyrics[songId]);
  const request = analysisRequests((requests) => requests[songId]);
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
  const seekable = !isUnsynced(timeline, song.duration * 1000);
  const translated = hasTranslations(songId);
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
  const explainable = canExplain(songId);
  // Nothing left to answer: the sentence on screen is answered (or timed out) or has no quiz, or no sentence is
  // playing at all.
  const settled =
    quizToggle &&
    !answerWait &&
    !(runEnd && beforeLyrics) &&
    (!current?.sentence.translation || (!!sentenceId && !!run.answers[sentenceId]));
  const skipTo = useSkipTarget(songId, settled);
  const explain = (id: string) => openBreakdown(songId, id);
  // The toast dismisses itself when its undo window closes.
  useEffect(() => {
    if (!addedId || addedExpiresAt === null) return;
    const timer = setTimeout(() => appStore.getState().dismissToast(), Math.max(0, addedExpiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [addedId, addedExpiresAt]);
  const status = request ? (
    <button
      type="button"
      aria-label="Song info"
      onClick={(event) => openMenuFrom(event.currentTarget, { kind: 'song', id: songId })}
      className="flex min-h-10 w-full items-center gap-[10px] px-4 text-left"
    >
      {request.status === 'failed' ? (
        <Label lines={1} className="flex-1" style={{ color: colors.red }}>
          Analysis failed
        </Label>
      ) : (
        <>
          <PixelSpinner color={colors.lavender} />
          <Label muted className="flex-1">
            {request.status === 'running' ? 'Analyzing song' : 'Analysis queued'}
          </Label>
        </>
      )}
    </button>
  ) : (
    lines.length > 0 &&
    !translated && (
      <Label muted className="block px-4 py-2.5">
        {noAnalysis}
      </Label>
    )
  );
  let body: ReactNode;
  if (loading)
    body = (
      <div className="flex flex-1 items-center justify-center">
        <PixelSpinner color={colors.coral} label="Loading song" />
      </div>
    );
  else if (quizToggle)
    body = (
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
        notice={translated ? undefined : noAnalysis}
        skip={skipTo === undefined ? undefined : <SkipAhead key={skipTo} songId={songId} index={skipTo} />}
        count={count}
        plain
      />
    );
  else if (!lines.length)
    body = (
      <div className="flex flex-1 items-center justify-center p-4">
        <Label muted>No lyrics for this song</Label>
      </div>
    );
  else
    body = (
      <>
        {/* The lyrics fade out at both edges as they scroll. */}
        <div className="min-h-0 flex-1 [mask-image:linear-gradient(transparent,#000_28px,#000_calc(100%-28px),transparent)]">
          <CenteredList
            key={songId}
            index={lineIndex}
            gapBefore={(index) => (sentenceAt[index] && sentenceAt[index].start < index ? 4 : 18)}
            header={showTranslations && info ? <SongIntro info={info} /> : undefined}
          >
            {lines.map((line, index) => {
              const sentence = sentenceAt[index];
              // Analyzed translations follow the whole sentence, so they sit under its last line.
              const isCurrent = sentence && occurrence ? sentence === occurrence : index === lineIndex;
              const translation =
                !showTranslations || !isCurrent
                  ? undefined
                  : sentence
                    ? sentence.end === index
                      ? lyrics?.sentences.find((item) => item.id === sentence.sentenceId)?.translation
                      : undefined
                    : (timeline[index]?.translation ?? line.translation);
              return (
                <ListenRow
                  // A chorus line repeats, so a line's position keeps its key unique.
                  // biome-ignore lint/suspicious/noArrayIndexKey: positional list
                  key={`${index}:${line.id}`}
                  line={line}
                  index={index}
                  current={isCurrent}
                  furigana={showTranslations}
                  translation={translation}
                  marked={!!sentence && reviewed.has(sentence.sentenceId)}
                  seekable={seekable}
                />
              );
            })}
          </CenteredList>
        </div>
        <div className="relative flex shrink-0 gap-2 px-[14px] pt-2 pb-3">
          {(showToast || runEnd) && (
            <div className="absolute right-[14px] bottom-full left-[14px] mb-2">
              {showToast ? <AddedToast /> : <RunEndToast />}
            </div>
          )}
          {explainable && sentenceId && (
            <PixelButton size={22} grow={1} label="Explain this sentence" onPress={() => explain(sentenceId)}>
              Explain
            </PixelButton>
          )}
          {canAdd || inReview ? (
            <PixelButton
              size={22}
              grow={2}
              on={canAdd}
              label={inReview ? 'In review' : 'Review this sentence later (L)'}
              onPress={() => {
                if (canAdd) appStore.getState().addLostMark();
              }}
            >
              {inReview ? 'In review' : 'Review later'}
            </PixelButton>
          ) : null}
        </div>
      </>
    );
  return (
    <>
      {status}
      {body}
      {playbackError && (
        <Label className="block px-4 pb-2" style={{ color: colors.red }}>
          {playbackError}
        </Label>
      )}
    </>
  );
}

/** "3 of 12" while quizzing, the sentence being played. */
function useSentenceCount(songId: string) {
  const quizToggle = appStore((state) => state.quizToggle);
  const lineIndex = appStore((state) => state.lineIndex);
  const answerWait = appStore((state) => state.answerWait);
  const sentences = libraryStore((state) => state.lyrics[songId]?.sentenceTimeline);
  const occurrence = answerWait?.occurrence ?? sentenceOccurrenceAt(songId, lineIndex);
  return quizToggle && occurrence && sentences
    ? `${sentences.indexOf(occurrence) + 1} of ${sentences.length}`
    : undefined;
}

/**
 * The song's fog map across the player, then "38% clear" and the combo: this run's live combo in gold while quizzing,
 * its best so far otherwise. Nothing for a song the quiz can't ask about.
 */
function FogHeader({ songId, size = 18 }: { songId: string; size?: number }) {
  const { tiles, percent } = useSongFog(songId);
  const quizToggle = appStore((state) => state.quizToggle);
  const combo = appStore((state) => (state.quizToggle ? state.run.combo : state.run.bestCombo));
  if (!tiles.length) return null;
  return (
    <div className="shrink-0">
      <FogStrip tiles={tiles} />
      <div className="mt-[7px] flex items-center">
        <Label pixel style={{ fontSize: size, color: percent === 100 ? colors.green : colors.muted }}>
          {percent}% clear
        </Label>
        {(quizToggle || combo > 0) && (
          <Label pixel className="ml-auto" style={{ fontSize: size, color: quizToggle ? colors.combo : colors.muted }}>
            {quizToggle ? `Combo ${combo}` : `Best combo ${combo}`}
          </Label>
        )}
      </div>
    </div>
  );
}

/**
 * Desktop Up next in the pane, with a close button back to the lyrics or quiz. Solid black edge to edge, covering the
 * harbor and the mascot.
 */
function PaneQueue() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <div className="flex shrink-0 items-center justify-between px-[26px] pb-2">
        <Label pixel className="text-[26px]">
          Up next
        </Label>
        <IconButton plain name="close" size={36} label="Hide Up next" onPress={toggleQueue} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-[26px]">
        <UpNext />
      </div>
    </div>
  );
}

/** The phone player's header: close, the song (opening Up next), playback speed and the song menu. */
function PhoneHeader({ song }: { song: Song }) {
  const router = useRouter();
  const navigate = useNavigate();
  return (
    <header className="flex shrink-0 items-center gap-[10px] px-[14px] pt-[max(env(safe-area-inset-top),10px)] pb-3">
      <IconButton
        plain
        name="down"
        size={36}
        iconScale={0.72}
        label="Close"
        onPress={() => (router.history.canGoBack() ? router.history.back() : navigate({ to: '/', replace: true }))}
      />
      {/* The song opens the full player: Up next and autoplay. */}
      <Link
        to="/full-player"
        aria-label={`Up next after ${song.title}`}
        className="flex min-w-0 flex-1 items-center gap-[10px] active:opacity-70"
      >
        <Cover song={getAlbum(song.albumId) ?? song} size={44} />
        <span className="block min-w-0 flex-1">
          <Label lines={1} className="text-[17px] leading-[22px]">
            {song.title}
          </Label>
          <Label lines={1} className="text-[13px] leading-[18px]" style={{ color: colors.dim }}>
            {song.artist}
          </Label>
        </span>
      </Link>
      <SpeedButton />
      <SongMenuButton song={song} plain />
    </header>
  );
}

/**
 * The player. The phone `/player` route mounts it full screen: header, fog map, lyrics or the quiz, then the
 * transport. The desktop shell mounts it as the harbor pane: the same song header, fog map and lyrics over the harbor,
 * with the mascot on the deck in the corner and the transport along the pane's
 * bottom (`PaneTransport`). With nothing playing she dozes.
 */
export function PlayerPane() {
  const desktop = useIsDesktop();
  const songId = appStore((state) => state.songId);
  const song = libraryStore((state) => (songId ? state.bySong[songId] : undefined));
  const queueOpen = queueStore((state) => state.open);
  const quizToggle = appStore((state) => state.quizToggle);
  if (desktop)
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
        <img
          src={harborArt('wide').src}
          alt=""
          draggable={false}
          className="pixelated absolute inset-0 h-full w-full object-cover object-bottom"
        />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(180deg,#000 0,#000e 50%,#000c 78%,#0009 100%)' }}
        />
        {/* She steps aside while quizzing, where the answers fill the bottom of the pane. */}
        {!(song && quizToggle) && (
          <div className="pointer-events-none absolute right-6 bottom-0">
            <Mascot size={132} pose={song ? 'play' : 'doze'} />
          </div>
        )}
        <div className="relative flex min-h-0 flex-1 flex-col pt-5">
          {song ? (
            <>
              <div className="flex shrink-0 flex-col gap-[14px] px-[26px] pb-3">
                <div className="flex items-center gap-3">
                  <Cover song={getAlbum(song.albumId) ?? song} size={64} />
                  <span className="block min-w-0 flex-1">
                    <Label lines={1} className="text-[22px] leading-7">
                      {song.title}
                    </Label>
                    <Label lines={1} className="text-sm" style={{ color: colors.dim }}>
                      {song.artist}
                    </Label>
                  </span>
                  <SpeedButton />
                  <SongMenuButton song={song} plain />
                </div>
                <FogHeader songId={song.id} size={20} />
              </div>
              {queueOpen ? <PaneQueue /> : <PlayerBody song={song} />}
            </>
          ) : (
            <Label className="block px-[26px]" style={{ color: colors.dim }}>
              Nothing playing
            </Label>
          )}
        </div>
      </div>
    );
  if (!song)
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-bg">
        <div className="px-[14px] pt-[max(env(safe-area-inset-top),10px)]">
          <IconButton plain name="down" size={36} iconScale={0.72} label="Close" onPress={() => history.back()} />
        </div>
        <Label className="block p-4" style={{ color: colors.dim }}>
          No song playing
        </Label>
      </div>
    );
  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-bg">
      <PhoneHeader song={song} />
      <div className="px-[14px] pb-2">
        <FogHeader songId={song.id} />
      </div>
      <PlayerBody song={song} />
      <PhoneTransport song={song} />
    </div>
  );
}
