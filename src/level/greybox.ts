import {
  CanvasTexture, Color, Group, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Label, LevelBuilder, Look } from './builder';
import { partGeometry } from './geometry';

const COLORS: Record<Look, number> = {
  floor: 0x8d949c,
  stone: 0xc3c8cd,
  dark: 0x6d7783,
  trim: 0xa8adb3,
  roof: 0xb9a48f,
  wood: 0xb58a5c,
  rail: 0xd98a3a,
  accent: 0x2f7fe0,
};

/** One metre grid with a heavier line every five. */
function gridTexture(): CanvasTexture {
  const px = 512;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, px, px);
  const cell = px / 5;
  for (let i = 0; i < 5; i++) {
    g.fillStyle = i === 0 ? '#9aa3ad' : '#d5dade';
    const w = i === 0 ? 5 : 2;
    g.fillRect(i * cell, 0, w, px);
    g.fillRect(0, i * cell, px, w);
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.setScalar(1 / 5);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 8;
  return t;
}

export function labelMesh(label: Label, color = '#1c2733'): Mesh {
  const c = document.createElement('canvas');
  const g = c.getContext('2d')!;
  const font = '600 96px system-ui, sans-serif';
  g.font = font;
  c.width = Math.ceil(g.measureText(label.text).width) + 24;
  c.height = 120;
  g.font = font;
  g.fillStyle = color;
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillText(label.text, c.width / 2, c.height / 2 + 4);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new Mesh(
    new PlaneGeometry((label.size * c.width) / c.height, label.size),
    new MeshStandardMaterial({ map, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  );
  mesh.position.copy(label.at);
  mesh.rotation.order = 'YXZ';
  // Reads correctly for someone moving along `yaw`.
  mesh.rotation.y = label.yaw + Math.PI;
  if (label.flat) mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}

/** Clean grey materials, one draw call per look. */
export function buildGreybox(level: LevelBuilder): Group {
  const group = new Group();
  const grid = gridTexture();
  const looks = new Set(level.parts.map((p) => p.look));
  for (const look of looks) {
    const geometry = mergeGeometries(level.parts.filter((p) => p.look === look).map((p) => partGeometry(p)));
    const material = new MeshStandardMaterial({
      color: new Color(COLORS[look]),
      map: look === 'accent' || look === 'rail' ? null : grid,
      roughness: 0.9,
      metalness: look === 'rail' ? 0.3 : 0,
    });
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = look !== 'floor' && look !== 'accent';
    mesh.receiveShadow = true;
    mesh.name = `level_${look}`;
    group.add(mesh);
  }
  for (const label of level.labels) group.add(labelMesh(label));
  return group;
}
