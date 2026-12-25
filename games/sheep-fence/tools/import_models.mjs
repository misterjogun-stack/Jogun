// Turns the licensed source models (assets/licensed/**) into the light files the game loads (assets/glb/*.glb):
// one file per distinct source (copies of the same file become one), only the animation clips the game plays,
// keyframes that only repeat dropped, textures WebP and no bigger than 512px. Run: node tools/import_models.mjs
// The source files are not in git (see assets/licensed/.gitignore): unpack the two model zips into assets/licensed first.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, statSync } from 'node:fs';

const SRC = 'assets/licensed/', OUT = 'assets/glb/';
export const MAP = {
  'animals/01-보더콜리.glb': 'husky', 'animals/04-허스키.glb': 'husky', 'animals/06-달마시안.glb': 'husky',
  'animals/02-골든리트리버.glb': 'fox', 'animals/03-시바견.glb': 'shiba', 'animals/05-웰시코기.glb': 'corgi',
  'animals/07-초코래브라도.glb': 'wolf', 'animals/09-늑대.glb': 'wolf', 'animals/08-양.glb': 'sheep', 'animals/10-나비.glb': 'butterfly',
  'environment/01-빨간헛간.glb': 'barn', 'environment/02-건초더미.glb': 'hay', 'environment/03-나무울타리-한칸.glb': 'fence',
  'environment/04-울타리문.glb': 'gate', 'environment/05-둥근활엽수.glb': 'tree_round', 'environment/06-소나무.glb': 'pine',
  'environment/07-과일나무-사과나무.glb': 'apple_tree', 'environment/08-야자수.glb': 'palm', 'environment/09-덤불.glb': 'bush',
  'environment/10-산울타리-한칸.glb': 'hedge', 'environment/11-바위1.glb': 'rock_0', 'environment/12-바위2.glb': 'rock_1',
  'environment/13-바위3.glb': 'rock_2', 'environment/14-바다바위섬1.glb': 'islet_0', 'environment/15-바다바위섬2.glb': 'islet_1',
  'environment/16-바다바위섬3.glb': 'islet_2', 'environment/17-고사리.glb': 'fern', 'environment/18-꽃덤불.glb': 'flower_bush',
  'environment/19-풀덤불.glb': 'grass', 'environment/20-연못수련.glb': 'lily',
  'props/01_뼈다귀.glb': 'bone', 'props/02_소방울.glb': 'cowbell', 'props/03_허수아비.glb': 'scarecrow', 'props/04_밀짚모자.glb': 'hat',
  'props/05_리본.glb': 'bow', 'props/06_선글라스.glb': 'shades', 'props/07_왕관.glb': 'crown',
  // pack 2
  'environment/21-울타리기둥.glb': 'post', 'environment/22-울타리가로대.glb': 'rail', 'environment/23-활엽수2.glb': 'tree_b',
  'environment/24-활엽수3.glb': 'tree_c', 'environment/25-자작나무.glb': 'birch', 'environment/26-야자수2.glb': 'palm_b',
  'environment/27-야자수3.glb': 'palm_c', 'environment/28-덤불2.glb': 'bush_b', 'environment/29-큰식물.glb': 'plant_big',
  'environment/30-꽃그룹.glb': 'flower_group', 'environment/31-꽃덤불들.glb': 'flower_bushes', 'environment/32-풀.glb': 'grass_b',
  'environment/33-키큰풀.glb': 'tall_grass', 'environment/34-버섯.glb': 'mushroom', 'environment/35-선반버섯.glb': 'shelf_mushroom',
};
const CLIPS = new Set(['Idle', 'Walk', 'Gallop', 'Run', 'Idle_Eating', 'Eating', 'Attack', 'Death', 'Fly', 'idle', 'walk', 'attack', 'dead']);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
mkdirSync(OUT, { recursive: true });
const done = new Map();
let inB = 0, outB = 0;
for (const [src, name] of Object.entries(MAP)) {
  const bytes = readFileSync(SRC + src), hash = createHash('sha1').update(bytes).digest('hex');
  inB += bytes.length;
  if (done.has(name)) { if (done.get(name) !== hash) throw new Error(`${src}: ${name} already made from a different file`); continue; }
  done.set(name, hash);
  const doc = await io.readBinary(bytes);
  const seen = new Set();
  for (const a of doc.getRoot().listAnimations()) {
    const base = a.getName().split('|').pop();
    if (!CLIPS.has(base) || seen.has(base)) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); continue; }
    seen.add(base); a.setName(base);
  }
  await doc.transform(resample(), prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [512, 512] }), prune());
  await io.write(OUT + name + '.glb', doc);
  const n = statSync(OUT + name + '.glb').size;
  outB += n;
  console.log(name.padEnd(12), (bytes.length / 1024).toFixed(0).padStart(6), 'KB ->', (n / 1024).toFixed(0).padStart(5), 'KB', [...seen].join(' '));
}
console.log(`${Object.keys(MAP).length} sources, ${done.size} files, ${(inB / 1048576).toFixed(1)} MB -> ${(outB / 1048576).toFixed(2)} MB`);
