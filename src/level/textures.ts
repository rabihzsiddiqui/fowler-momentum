import { DataTexture, LinearFilter, LinearMipmapLinearFilter, type PixelFormat, RGBAFormat, RedFormat, RepeatWrapping, SRGBColorSpace, type Texture } from 'three';
import { RELIEFS, type Relief, type ReliefKind, blotches, relief } from './relief';
import ReliefWorker from './relief.worker?worker&inline';

/** A physically based surface that repeats without a seam. */
export interface Skin {
  map: Texture;
  normal: Texture;
  /** Red: how open to the sky. Green: roughness. Blue: metal. Alpha: height. */
  detail: Texture;
}
export type Skins = Record<ReliefKind, Skin>;

/** Metres that go with one step of the texture coordinates. */
export const TILE = 4;

function picture(data: Uint8Array, size: number, sharpness: number, format: PixelFormat = RGBAFormat): DataTexture {
  const t = new DataTexture(data, size, size, format);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  // Floors are mostly seen at a shallow angle.
  t.anisotropy = sharpness;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

function upload(kind: ReliefKind, { size, color, normal, detail }: Relief): Skin {
  const skin = { map: picture(color, size, 8), normal: picture(normal, size, 8), detail: picture(detail, size, 4) };
  skin.map.colorSpace = SRGBColorSpace;
  const repeat = TILE / RELIEFS[kind].span;
  for (const t of [skin.map, skin.normal, skin.detail]) t.repeat.set(repeat, repeat);
  return skin;
}

function inWorker(kind: ReliefKind): Promise<Relief> {
  return new Promise((resolve, reject) => {
    const worker = new ReliefWorker();
    worker.onmessage = ({ data }: MessageEvent<Relief>) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      worker.terminate();
      reject(new Error(e.message));
    };
    worker.postMessage(kind);
  });
}

/** All surfaces of the maps, made on the spot and all at the same time. `progress` hears how much of it is done, 0 to 1. */
export async function loadSkins(progress: (share: number) => void): Promise<Skins> {
  const kinds = Object.keys(RELIEFS) as ReliefKind[];
  let done = 0;
  const made = await Promise.all(kinds.map(async (kind) => {
    const skin = await inWorker(kind).catch(() => relief(kind)); // Some pages may not start workers. The page then does the work itself.
    progress(++done / kinds.length);
    return skin;
  }));
  return Object.fromEntries(kinds.map((kind, i) => [kind, upload(kind, made[i])])) as Skins;
}

const weather = { value: null as Texture | null };
/** Broad blotches for stains, damp and wisps of mist. They take no notice of the stones, so the pattern never looks repeated. */
export function weatherMap(): { value: Texture | null } {
  weather.value ??= picture(Uint8Array.from(blotches(256, 4, 4, 5, 83), (x) => x * 255), 256, 1, RedFormat);
  return weather;
}
