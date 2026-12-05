import { Canvas, Picture, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import { makeView, type FrameInfo } from '@/render/arena';
import { renderArenaFrame } from '@/render/skiaPainter';
import { EPILOGUE, type Timeline } from '@/render/timeline';

/** Seconds of "READY" before the first tick. */
export const INTRO = 1;

type Props = {
  timeline: Timeline;
  info: FrameInfo;
  paused: boolean;
  speed: number;
  /** Changing this restarts playback from the intro. */
  playKey: number;
  /** Called once when the epilogue finishes. */
  onDone?: () => void;
  /** Called each frame playback moves forward, with the playback time span (from, to]. For sounds, haptics and tutorials. */
  onAdvance?: (from: number, to: number) => void;
};

/**
 * Replays a recorded fight. A display-linked loop advances playback time and
 * records each frame as a Skia picture; nothing here affects the outcome.
 */
export function ArenaView({ timeline, info, paused, speed, playKey, onDone, onAdvance }: Props) {
  const { width, height } = useWindowDimensions();
  const view = useMemo(() => makeView(width, height), [width, height]);
  const [pic, setPic] = useState<SkPicture | null>(null);
  const live = useRef({ paused, speed, info, onDone, onAdvance });
  useLayoutEffect(() => {
    live.current = { paused, speed, info, onDone, onAdvance };
  });

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let t = -INTRO;
    let drawn = NaN;
    let done = false;
    const end = timeline.duration + EPILOGUE;
    const loop = (now: number) => {
      // Cap the step so a stall or a return from background never skips the fight.
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const { paused: isPaused, speed: spd, info: names, onDone: finished, onAdvance: advanced } = live.current;
      if (!isPaused) {
        const from = t;
        t = Math.min(end, t + dt * spd);
        if (t > from) advanced?.(from, t);
      }
      if (t !== drawn) {
        setPic(renderArenaFrame(view, timeline, t, names));
        drawn = t;
      }
      if (!done && t >= end) {
        done = true;
        finished?.();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [timeline, view, playKey]);

  return <Canvas style={StyleSheet.absoluteFill}>{pic ? <Picture picture={pic} /> : null}</Canvas>;
}
