import { Skia, type SkImage } from '@shopify/react-native-skia';
import { Asset } from 'expo-asset';

import { SPRITE_MODULES } from './sprites.generated';

const images = new Map<string, SkImage>();

export const spriteImage = (key: string) => images.get(key);

/**
 * Decodes every bundled part sprite once. A sprite that fails to load is left
 * out, so its part falls back to the procedural shapes instead of breaking.
 */
export async function loadSprites(): Promise<void> {
  await Promise.all(
    Object.entries(SPRITE_MODULES).map(async ([key, module]) => {
      try {
        const asset = Asset.fromModule(module);
        await asset.downloadAsync();
        const data = await Skia.Data.fromURI(asset.localUri ?? asset.uri);
        const image = Skia.Image.MakeImageFromEncoded(data);
        if (image) images.set(key, image);
      } catch {
        // Missing art is not fatal.
      }
    }),
  );
}
