import { appStore } from '@kashi-koi/core/store/appStore';
import { libraryStore } from '@kashi-koi/core/store/libraryStore';
import { settingsStore } from '@kashi-koi/core/store/settingsStore';
import type { Song } from '@kashi-koi/core/types/domain';
import { colors } from '@kashi-koi/design/tokens';
import { useLocation } from '@tanstack/react-router';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { queueStore, toggleQueue } from '@/lib/panels';
import { Icon } from './Icon';
import { PixelFrame } from './PixelFrame';
import { QuizSwitch } from './PlayerControls';
import { ProgressLine, time } from './ProgressLine';
import { IconButton, Label } from './ui';

/** Play, pause or replay (after a held quiz answer, or a finished clip), shared by both transports. */
function usePlayButton(clipReview = false) {
  const playing = appStore((state) => state.playing && (clipReview || !state.clipPlayback));
  const ended = appStore((state) => (clipReview ? !!state.clipPlayback?.ended : !!state.answerWait));
  const loading = appStore((state) => state.loading);
  return {
    icon: playing ? ('pause' as const) : ended ? ('refresh' as const) : ('play' as const),
    label: playing ? 'Pause' : ended ? 'Replay' : 'Play',
    disabled: loading,
    press: () => (ended && !clipReview ? appStore.getState().replayLine() : appStore.getState().setPlaying(!playing)),
  };
}

/** Furigana and translations on or off. Dimmed while quizzing, where the quiz decides what shows. */
function TranslateToggle({ size }: { size: number }) {
  const on = settingsStore((state) => state.showTranslations);
  const quiz = appStore((state) => state.quizToggle);
  return (
    <button
      type="button"
      aria-label={on ? 'Hide furigana and translations' : 'Show furigana and translations'}
      aria-pressed={on}
      onClick={() => settingsStore.getState().toggleTranslations()}
      className="flex size-10 shrink-0 items-center justify-center transition-[filter] active:opacity-70 hover:brightness-125"
    >
      <Icon name="translate" size={size} color={on && !quiz ? colors.lavender : colors.dim} />
    </button>
  );
}

/** Arrow keys on the focused volume slider step this far. */
const VOLUME_STEP = 0.1;
/** How long the volume slider stays out after the pointer (or focus) leaves the speaker. */
const VOLUME_HIDE_MS = 2000;

/**
 * Desktop volume: a speaker that mutes and unmutes, and a short coral slider. The slider slides out to the speaker's
 * left (so the speaker stays under the pointer) while the pointer or keyboard focus is on either, and tucks away again
 * a moment after it leaves. Click or drag sets the volume as you go; arrow keys step it.
 */
function VolumeControl() {
  const volume = settingsStore((state) => (state.muted ? 0 : state.volume));
  const set = settingsStore.getState().setVolume;
  const [open, setOpen] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const group = useRef<HTMLFieldSetElement>(null);
  // Only a mouse counts as hovering: on touch, :hover sticks to the last tap and would keep the slider out for good.
  const mouseOver = useRef(false);
  const show = () => {
    window.clearTimeout(hideTimer.current);
    setOpen(true);
  };
  const hideSoon = () => {
    window.clearTimeout(hideTimer.current);
    // It stays out while the pointer is still over it or keyboard focus is inside.
    hideTimer.current = window.setTimeout(() => {
      if (!mouseOver.current && !group.current?.querySelector(':focus-visible')) setOpen(false);
    }, VOLUME_HIDE_MS);
  };
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    set((event.clientX - rect.left) / rect.width);
  };
  return (
    // Reversed so the slider sits left of the speaker but still follows it in tab order.
    <fieldset
      ref={group}
      aria-label="Volume"
      className="flex shrink-0 flex-row-reverse items-center"
      onPointerEnter={(event) => {
        mouseOver.current = event.pointerType === 'mouse';
        show();
      }}
      onPointerLeave={() => {
        mouseOver.current = false;
        hideSoon();
      }}
      onFocus={show}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) hideSoon();
      }}
    >
      <IconButton
        plain
        name={volume > 0 ? 'volume' : 'volumeOff'}
        size={32}
        iconScale={0.66}
        color={volume > 0 ? colors.lavender : colors.dim}
        label={volume > 0 ? 'Mute' : 'Unmute'}
        onPress={() => settingsStore.getState().toggleMute()}
      />
      {/* Collapsed to zero width when hidden, so the seek line gets the room back. */}
      <div
        className="overflow-hidden transition-[width] duration-150 ease-out"
        style={{ width: open ? 72 : 0 }}
        aria-hidden={!open}
      >
        <div
          role="slider"
          tabIndex={open ? 0 : -1}
          aria-label="Volume"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(volume * 100)}
          onKeyDown={(event) => {
            const to = {
              ArrowLeft: volume - VOLUME_STEP,
              ArrowDown: volume - VOLUME_STEP,
              ArrowRight: volume + VOLUME_STEP,
              ArrowUp: volume + VOLUME_STEP,
              Home: 0,
              End: 1,
            }[event.key];
            if (to === undefined) return;
            event.preventDefault();
            event.stopPropagation();
            set(Math.round(to * 10) / 10);
          }}
          // A mouse drag doesn't take focus, so the arrow keys keep stepping lyric lines once the slider hides.
          onMouseDown={(event) => event.preventDefault()}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            at(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) at(event);
          }}
          className="mr-1.5 flex h-7 w-[66px] cursor-pointer touch-none items-center outline-offset-[-2px] select-none"
        >
          <span className="block h-1 w-full" style={{ background: colors.line }}>
            <span className="block h-full" style={{ width: `${volume * 100}%`, background: colors.coral }} />
          </span>
        </div>
      </div>
    </fieldset>
  );
}

/** The song's position, scrubbable; subscribes on its own so the transport doesn't re-render every tick. */
function Scrubber({ times }: { times: 'below' | 'beside' }) {
  const position = appStore((state) => state.positionMs),
    duration = appStore((state) => state.durationMs);
  const line = (
    <ProgressLine
      progress={duration ? position / duration : 0}
      total={duration}
      track={colors.line}
      onSeek={(ms) => appStore.getState().seek(ms)}
    />
  );
  if (times === 'beside')
    return (
      <>
        <div className="min-w-10 flex-1 pt-3">{line}</div>
        {/* A narrow pane (windows under about 1380px) drops the times so the seek line keeps room. */}
        <Label pixel className="shrink-0 text-[18px] tabular-nums @max-[580px]:hidden" style={{ color: colors.dim }}>
          {time(position)} / {time(duration)}
        </Label>
      </>
    );
  return (
    <div className="pt-3">
      {line}
      <div className="flex">
        <Label pixel className="text-[16px]" style={{ color: colors.dim }}>
          {time(position)}
        </Label>
        <Label pixel className="ml-auto text-[16px]" style={{ color: colors.dim }}>
          {time(duration)}
        </Label>
      </div>
    </div>
  );
}

/** A clip's progress in clip review, counted from the clip's start; display only, clips don't seek. */
function ClipProgress() {
  const position = appStore((state) =>
    state.clipPlayback ? Math.max(0, state.clipPlayback.positionMs - state.clipPlayback.startMs) : 0,
  );
  const length = appStore((state) => (state.clipPlayback ? state.clipPlayback.endMs - state.clipPlayback.startMs : 0));
  return (
    <>
      <div className="min-w-0 flex-1">
        <ProgressLine progress={length ? position / length : 0} track={colors.line} />
      </div>
      <Label pixel className="shrink-0 text-[18px] tabular-nums" style={{ color: colors.dim }}>
        {time(position)} / {time(length)}
      </Label>
    </>
  );
}

/**
 * The phone player's bottom: the scrubber with both times, then translate, previous, the big coral play button,
 * next, and the quiz switch.
 */
export function PhoneTransport({ song }: { song: Song }) {
  const play = usePlayButton();
  return (
    <div className="shrink-0 px-[14px] pb-[max(calc(env(safe-area-inset-bottom)+4px),14px)]">
      <Scrubber times="below" />
      <div className="flex items-center justify-between px-2 pt-1.5">
        <TranslateToggle size={26} />
        <IconButton
          plain
          name="skipPrevious"
          size={44}
          iconScale={0.68}
          label="Previous song"
          onPress={() => appStore.getState().skipBack()}
        />
        <button
          type="button"
          aria-label={play.label}
          disabled={play.disabled}
          onClick={play.press}
          className="block transition-[filter] active:opacity-80 enabled:hover:brightness-110 disabled:opacity-45"
        >
          <PixelFrame fill={colors.coral} border={colors.coralBorder} steps={3} contentClassName="p-[14px]">
            <Icon name={play.icon} size={30} />
          </PixelFrame>
        </button>
        <IconButton
          plain
          name="skipNext"
          size={44}
          iconScale={0.68}
          label="Next song"
          onPress={() => appStore.getState().nextSong()}
        />
        <QuizSwitch song={song} />
      </div>
    </div>
  );
}

/**
 * The desktop's transport along the bottom of the harbor pane: previous, play, next, the scrubber with its times,
 * volume, translate, the quiz switch and Up next. During clip review it follows the clip: the skips are disabled, the times
 * count over the clip and the song controls step aside. Nothing until there is a song.
 */
export function PaneTransport() {
  const onClipReview = useLocation({ select: (location) => location.pathname === '/clip-review' });
  // Clip mode only while a session runs. Its end screen gets the normal bar back, so Play resumes the song.
  const clipReview = appStore((state) => onClipReview && !!state.clipReview);
  const songId = appStore((state) => (clipReview ? state.clipPlayback?.songId : state.songId));
  const song = libraryStore((state) => (songId ? state.bySong[songId] : undefined));
  const queueOpen = queueStore((state) => state.open);
  // During clip review the pane holds the clip, so a failed clip's error shows here instead.
  const clipError = appStore((state) => (clipReview ? state.playbackError : null));
  const play = usePlayButton(clipReview);
  if (!song) return null;
  return (
    <section
      aria-label="Playback"
      className="@container relative flex h-[62px] shrink-0 items-center gap-3 border-t-2 border-line bg-bg px-5"
    >
      <IconButton
        plain
        name="skipPrevious"
        size={32}
        iconScale={0.75}
        label="Previous song"
        disabled={clipReview}
        onPress={() => appStore.getState().skipBack()}
      />
      <IconButton
        plain
        name={play.icon}
        size={32}
        iconScale={0.82}
        label={play.label}
        disabled={play.disabled}
        onPress={play.press}
      />
      <IconButton
        plain
        name="skipNext"
        size={32}
        iconScale={0.75}
        label="Next song"
        disabled={clipReview}
        onPress={() => appStore.getState().nextSong()}
      />
      {clipError ? (
        <span role="alert" className="block min-w-0 flex-1">
          <Label lines={1} className="text-[13px]" style={{ color: colors.red }}>
            {clipError}
          </Label>
        </span>
      ) : clipReview ? (
        <ClipProgress />
      ) : (
        <Scrubber times="beside" />
      )}
      {!clipReview && (
        <>
          <VolumeControl />
          <TranslateToggle size={22} />
          <QuizSwitch song={song} compactBelow />
          <IconButton
            plain
            name="queue"
            size={32}
            iconScale={0.7}
            color={queueOpen ? colors.coral : colors.lavender}
            label={queueOpen ? 'Hide Up next' : 'Show Up next'}
            onPress={toggleQueue}
          />
        </>
      )}
    </section>
  );
}
