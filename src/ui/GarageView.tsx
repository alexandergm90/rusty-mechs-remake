import { Canvas, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { useIsFocused } from 'expo-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Build } from '@/game/buildCode';
import { drawGarage, hitSlot, type GarageAnim } from '@/render/garage';
import { SkiaPainter } from '@/render/skiaPainter';
import { feel } from '@/services/feel';

type Props = {
  width: number;
  height: number;
  build: Build;
  anims: readonly GarageAnim[];
  /** Tap on a part of the machine. */
  onTapPart?: (slot: NonNullable<ReturnType<typeof hitSlot>>) => void;
};

/** Seconds on the clock the garage animations use. */
export const garageNow = () => performance.now() / 1000;

/** The animated workshop stage. Runs only while the screen is focused. */
export function GarageView({ width, height, build, anims, onTapPart }: Props) {
  const focused = useIsFocused();
  const [pic, setPic] = useState<SkPicture | null>(null);
  const live = useRef({ build, anims });
  useLayoutEffect(() => {
    live.current = { build, anims };
  });

  useEffect(() => {
    if (!focused) return;
    let raf = 0;
    const loop = () => {
      const rec = Skia.PictureRecorder();
      const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, width, height));
      drawGarage(new SkiaPainter(canvas), width, height, live.current.build, live.current.anims, garageNow(), feel.reduceMotion);
      setPic(rec.finishRecordingAsPicture());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [focused, width, height]);

  return (
    <View style={{ width, height }}>
      <Canvas style={{ width, height }}>{pic ? <Picture picture={pic} /> : null}</Canvas>
      {onTapPart && (
        <Pressable
          accessibilityLabel="Your machine. Tap a part to see it work."
          style={{ position: 'absolute', left: 0, top: 0, width, height }}
          onPress={(e) => {
            const slot = hitSlot(width, height, live.current.build, e.nativeEvent.locationX, e.nativeEvent.locationY);
            if (slot) onTapPart(slot);
          }}
        />
      )}
    </View>
  );
}
