import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import type { Build } from '@/game/buildCode';
import { IDLE_POSE, drawMech, rigAnchors } from '@/render/rig';
import { SkiaPainter } from '@/render/skiaPainter';

/** Static mech at garage scale, drawn with the same rig as the arena. */
export function MechPreview({ build, size, style }: { build: Build; size: number; style?: StyleProp<ViewStyle> }) {
  const picture = useMemo(() => {
    const rec = Skia.PictureRecorder();
    const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, size, size));
    const p = new SkiaPainter(canvas);
    const scale = size / 190;
    const { height } = rigAnchors(build);
    p.translate(size / 2 - 10 * scale, size / 2 + ((height + 20) / 2) * scale);
    p.scale(scale, scale);
    drawMech(p, build, IDLE_POSE);
    return rec.finishRecordingAsPicture();
  }, [build, size]);
  return (
    <Canvas style={[{ width: size, height: size }, style]}>
      <Picture picture={picture} />
    </Canvas>
  );
}
