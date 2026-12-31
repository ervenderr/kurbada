// One shader for the road strip and all ground, so they cannot differ in colour where they meet.
// Textures are laid out on the world's x and z (every size divides 64 m). Markings are computed, and get fainter instead
// of flickering when they are thinner than a pixel.
import * as THREE from 'three';
import { PROFILE, SURFACE } from './config.js';
import { DAMAGE } from './textures.js';

const f = (v) => Number(v).toFixed(4);
const LANE_MIDDLE = 1.78; // of the pavement of one lane, from the centre line

const VERTEX_HEAD = /* glsl */ `
attribute vec2 ground;
varying vec2 vGround;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vFacing;
#ifdef ROAD
attribute vec4 road;
attribute float base;
varying vec4 vRoad;
varying float vBase;
#endif
`;
const VERTEX = /* glsl */ `
vGround = ground;
vLocal = position;
vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
vFacing = normal;
#ifdef ROAD
vRoad = road;
vBase = base;
#endif
`;

const FRAGMENT_HEAD = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray colorMap;
uniform sampler2DArray dataMap;
uniform sampler2D noiseMap;
varying vec2 vGround;
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vFacing;
#ifdef ROAD
uniform sampler2DArray damageMap;
varying vec4 vRoad;
varying float vBase;
#endif

const float ASPHALT = 0.0, CONCRETE = 1.0, GRAVEL = 2.0, SOIL = 3.0, GRASS = 4.0, ROCK = 5.0, CANOPY = 6.0;

struct Surface { vec3 color; vec3 lean; float rough; }; // lean is added to the normal, in world axes

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
Surface blend(Surface a, Surface b, float t) { return Surface(mix(a.color, b.color, t), mix(a.lean, b.lean, t), mix(a.rough, b.rough, t)); }

// Lying flat, one copy every 'size' metres.
Surface flatOn(float layer, vec2 at, vec2 dx, vec2 dy, float size, float strength) {
  vec3 uv = vec3(at / size, layer);
  vec3 d = textureGrad(dataMap, uv, dx / size, dy / size).xyz;
  vec2 n = (d.xy * 2.0 - 1.0) * strength;
  return Surface(textureGrad(colorMap, uv, dx / size, dy / size).rgb, vec3(n.x, 0.0, -n.y), d.z);
}

// Projected from the sides, for steep banks.
Surface sideOn(float layer, vec3 p, vec3 dx, vec3 dy, vec3 facing, float size, float strength) {
  float z = smoothstep(0.35, 0.65, abs(facing.z) / (abs(facing.x) + abs(facing.z) + 1e-4));
  vec3 a = vec3(p.zy / size, layer);
  vec3 b = vec3(p.xy / size, layer);
  vec3 da = textureGrad(dataMap, a, dx.zy / size, dy.zy / size).xyz;
  vec3 db = textureGrad(dataMap, b, dx.xy / size, dy.xy / size).xyz;
  vec3 ca = textureGrad(colorMap, a, dx.zy / size, dy.zy / size).rgb;
  vec3 cb = textureGrad(colorMap, b, dx.xy / size, dy.xy / size).rgb;
  vec2 na = (da.xy * 2.0 - 1.0) * strength;
  vec2 nb = (db.xy * 2.0 - 1.0) * strength;
  return Surface(mix(ca, cb, z), mix(vec3(0.0, -na.y, na.x), vec3(nb.x, -nb.y, 0.0), z), mix(da.z, db.z, z));
}

// How much of a pixel a line at 'at', 'half' wide each way, covers.
float covers(float at, float halfWidth, float x, float pixel) {
  float w = max(pixel, 1e-4);
  return clamp((min(x + w * 0.5, at + halfWidth) - max(x - w * 0.5, at - halfWidth)) / w, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
vec3 facing = normalize(vFacing);
vec3 pdx = dFdx(vLocal);
vec3 pdy = dFdy(vLocal);
vec2 at = vLocal.xz;
float far = length(vViewPosition);
float big = texture2D(noiseMap, vWorld.xz / 1100.0).r;
float mid = texture2D(noiseMap, vWorld.xz / 170.0).g;
float small = texture2D(noiseMap, at / 21.3333).b;
float fine = texture2D(noiseMap, at / 8.0).a;
float steep = 1.0 - facing.y;
float away = vGround.x;
Surface surface;

{
  // bare earth: where the hill was cut, on steep banks, and in patches
  float bare = max(smoothstep(0.1, 0.9, vGround.y), 0.35 * smoothstep(-0.1, -0.8, vGround.y)) * (1.0 - smoothstep(24.0, 50.0, away));
  float soilAmount = smoothstep(0.42, 0.62, bare * 0.6 + steep * 0.7 + (small - 0.5) * 0.45 + (mid - 0.5) * 0.6 + 0.08);
  float rockAmount = smoothstep(0.44, 0.6, steep + (mid - 0.5) * 0.45 + (small - 0.5) * 0.18);
  float canopy = smoothstep(26.0, 44.0, away + (mid - 0.5) * 26.0 + (small - 0.5) * 8.0);
  soilAmount *= 1.0 - canopy * 0.85;
  rockAmount *= 1.0 - canopy * 0.75;

  // Treetops painted on the ground only pass from a distance. Close by, plants stand there and this is the floor below.
  float treetops = smoothstep(22.0, 70.0, far);
  float woods = canopy * treetops;
  float wild = smoothstep(600.0, 850.0, away); // no tree pictures stand out here, so the ground itself must look like forest

  surface = Surface(vec3(0.0), vec3(0.0), 1.0);
  if (woods > 0.01) {
    Surface trees = flatOn(CANOPY, at, pdx.xz, pdy.xz, 64.0, 1.5);
    vec2 turned = vec2(at.x * 0.8 - at.y * 0.6, at.x * 0.6 + at.y * 0.8);
    vec2 tdx = vec2(pdx.x * 0.8 - pdx.z * 0.6, pdx.x * 0.6 + pdx.z * 0.8);
    vec2 tdy = vec2(pdy.x * 0.8 - pdy.z * 0.6, pdy.x * 0.6 + pdy.z * 0.8);
    trees.color = mix(trees.color, textureGrad(colorMap, vec3(turned / 97.0, CANOPY), tdx / 97.0, tdy / 97.0).rgb, 0.45);
    float clearing = smoothstep(0.62, 0.78, mid * 0.6 + big * 0.5) * (1.0 - 0.75 * wild); // open slopes of cogon grass
    trees.color *= mix(vec3(0.72, 0.86, 0.72), vec3(1.2, 1.12, 0.92), big);
    trees.color = mix(trees.color, vec3(0.155, 0.165, 0.052) * (0.75 + small * 0.5), clearing * 0.75);
    trees.color *= mix(vec3(1.0), vec3(0.5, 0.52, 0.44) * (0.5 + mid), wild);
    trees.lean *= 1.0 - clearing * 0.75;
    trees.rough = 1.0; // leaves in shade must not mirror the blue sky
    surface = trees;
  }
  if (woods < 0.99) {
    Surface near = flatOn(GRASS, at, pdx.xz, pdy.xz, 2.0, 0.9);
    near.rough = 1.0;
    vec3 wide = textureGrad(colorMap, vec3(at.yx / 7.1111, GRASS), pdx.zx / 7.1111, pdy.zx / 7.1111).rgb;
    float l = mix(luma(near.color), luma(wide), 0.35);
    vec3 green = l * mix(vec3(0.23, 0.37, 0.09), vec3(0.5, 0.48, 0.19), smoothstep(0.35, 0.8, mid * 0.5 + small * 0.5));
    near.color = mix(near.color * vec3(0.4, 0.45, 0.28), green, 0.7);
    float litter = canopy * smoothstep(0.3, 0.7, small * 0.6 + fine * 0.4) * 0.6; // fallen leaves and bare earth under trees
    soilAmount = max(soilAmount, litter);
    if (soilAmount > 0.01) {
      Surface soil = flatOn(SOIL, at, pdx.xz, pdy.xz, 2.6667, 1.0);
      if (steep > 0.14) soil = blend(soil, sideOn(SOIL, vLocal, pdx, pdy, facing, 3.2, 1.3), smoothstep(0.14, 0.34, steep));
      soil.color *= mix(vec3(0.85, 1.15, 1.05), vec3(1.5, 2.1, 1.9), mid * 0.6 + small * 0.4);
      soil.rough = 1.0;
      near = blend(near, soil, clamp(soilAmount * 1.3 - (1.0 - soilAmount) * luma(near.color) * 2.0, 0.0, 1.0));
    }
    if (rockAmount > 0.01) {
      Surface rock = sideOn(ROCK, vLocal, pdx, pdy, facing, 5.3333, 1.7);
      rock.color *= mix(vec3(0.5, 0.5, 0.48), vec3(0.85, 0.8, 0.74), small);
      near = blend(near, rock, rockAmount);
    }
    float bushy = smoothstep(11.0, 17.0, away + (small - 0.5) * 16.0 + (mid - 0.5) * 12.0) * (1.0 - soilAmount) * (1.0 - rockAmount) * treetops;
    if (bushy > 0.01) { // low scrub: the same treetops, much smaller
      Surface scrub = flatOn(CANOPY, at, pdx.xz, pdy.xz, 10.6667, 1.4);
      scrub.rough = 1.0;
      scrub.color *= mix(vec3(0.62, 0.72, 0.5), vec3(1.0, 0.95, 0.75), mid);
      near = blend(near, scrub, bushy * 0.85);
    }
    surface = blend(near, surface, woods);
  }
}

#ifdef ROAD
{
  float o = vRoad.x;
  float off = abs(o);
  float s = vRoad.y;
  float pixelO = fwidth(o);
  float pixelS = fwidth(s);
  float concrete = smoothstep(0.5 - max(pixelS, 0.02), 0.5 + max(pixelS, 0.02), vRoad.z);
  vec3 dust = vec3(0.215, 0.163, 0.112);

  // gravel shoulder, with grass creeping in
  Surface gravel = flatOn(GRAVEL, at, pdx.xz, pdy.xz, 2.0, 1.1);
  gravel.color = mix(gravel.color * vec3(0.62, 0.54, 0.47), dust * (0.7 + fine * 0.6), 0.35 + 0.35 * mid);
  float verge = smoothstep(4.0, 5.3, off + (small - 0.5) * 2.2 + (fine - 0.5) * 0.7);
  surface = blend(gravel, surface, verge);
  // concrete ditch
  float lined = smoothstep(0.35, 0.65, vRoad.w) * covers(${f((PROFILE.ditch.from + PROFILE.ditch.to) / 2)}, ${f((PROFILE.ditch.to - PROFILE.ditch.from) / 2 + 0.14)}, off, pixelO);
  if (lined > 0.0) {
    if (far < 120.0) facing = normalize(mix(facing, normalize(cross(pdx, pdy)) * sign(cross(pdx, pdy).y), lined)); // flat walls, sharp corners
    Surface wall = flatOn(CONCRETE, at, pdx.xz, pdy.xz, 2.0, 0.8);
    float inside = covers(${f((PROFILE.ditch.from + PROFILE.ditch.to) / 2)}, ${f((PROFILE.ditch.to - PROFILE.ditch.from) / 2)}, off, pixelO);
    float bottom = covers(${f((PROFILE.ditch.from + PROFILE.ditch.to) / 2)}, ${f((PROFILE.ditch.to - PROFILE.ditch.from) / 2 - PROFILE.ditch.wall)}, off, max(pixelO, 0.12));
    wall.color *= mix(vec3(0.66, 0.67, 0.63), mix(vec3(0.34, 0.35, 0.31), vec3(0.13, 0.13, 0.1), bottom), inside);
    wall.color = mix(wall.color, dust * 0.45, bottom * smoothstep(0.4, 0.65, small));
    surface = blend(surface, wall, lined * (1.0 - 0.75 * smoothstep(0.62, 0.8, small)));
  }

  float edge = 3.56 + (small - 0.5) * 0.34 + (fine - 0.5) * 0.22 + concrete * 0.12;
  float soft = max(pixelO, 0.035);
  float paved = 1.0 - smoothstep(edge - soft, edge + soft, off);
  if (paved > 0.0) {
    vec2 ds = vec2(dFdx(s), dFdy(s));
    vec2 dOff = vec2(dFdx(o), dFdy(o));
    // Each lane is cut into cells with a drawing of cracks picked for each, turned round at random and bent by noise that
    // depends on the place along the route, so the few drawings never look the same twice.
    float side = step(0.0, o);
    float along = s + (1.0 - side) * ${f(DAMAGE.length / 2)}; // the lanes' cells are staggered
    float cell = floor(along / ${f(DAMAGE.length)});
    float place = floor(vBase + 0.5) * 64.0 + s;
    vec2 id = vec2(cell + floor(vBase + 0.5) * ${f(64 / DAMAGE.length)}, side * 17.0);
    float drawing = floor(rand(id + 3.7) * 0.9999 * (concrete > 0.5 ? ${f(DAMAGE.concrete)} : ${f(DAMAGE.asphalt)})) + (concrete > 0.5 ? ${f(DAMAGE.asphalt)} : 0.0);
    vec2 turn = vec2(rand(id + 8.1) < 0.5 ? -1.0 : 1.0, rand(id + 5.3) < 0.5 ? -1.0 : 1.0);
    vec4 bend = texture2D(noiseMap, vec2(place / 43.0 + o / 31.0, place / 977.0 + o / 17.0)) - 0.5;
    // drawn shorter by a random amount and slid along by what that leaves free, so the spacing of the cracks differs too
    float squeeze = mix(1.0, 1.9, rand(id + 14.3));
    float slide = (rand(id + 15.7) - 0.5) * (1.0 - 1.0 / squeeze) * ${f(DAMAGE.length)};
    vec2 lanePos = vec2(off - ${f(LANE_MIDDLE)} + bend.b * 0.75 + bend.a * 0.09, (along - (cell + 0.5) * ${f(DAMAGE.length)} - slide) * squeeze + bend.g * 0.7) * turn;
    vec2 perTile = turn * vec2(1.0, squeeze) / vec2(${f(DAMAGE.width)}, ${f(DAMAGE.length)});
    vec2 damage = textureGrad(damageMap, vec3(lanePos / vec2(${f(DAMAGE.width)}, ${f(DAMAGE.length)}) + 0.5, drawing), vec2(dOff.x, ds.x) * perTile, vec2(dOff.y, ds.y) * perTile).rg;
    // some stretches are good, others bad
    float decay = clamp(texture2D(noiseMap, vec2(place / 1370.0, 0.31)).r * 0.75 + rand(id + 1.9) * 0.5, 0.0, 1.0);

    // the scanned surface twice at different sizes and angles, so no repeat shows
    vec2 turned = vec2(at.x * 0.6 - at.y * 0.8, at.x * 0.8 + at.y * 0.6);
    vec2 tdx = vec2(pdx.x * 0.6 - pdx.z * 0.8, pdx.x * 0.8 + pdx.z * 0.6);
    vec2 tdy = vec2(pdy.x * 0.6 - pdy.z * 0.8, pdy.x * 0.8 + pdy.z * 0.6);
    float kind = concrete > 0.5 ? CONCRETE : ASPHALT;
    Surface top = flatOn(kind, at, pdx.xz, pdy.xz, 2.1333, 1.0);
    vec3 other = textureGrad(colorMap, vec3(turned / 5.7, kind), tdx / 5.7, tdy / 5.7).rgb;
    float grain = luma(top.color);
    top.color = mix(top.color, other, 0.4);

    float lane = off - 1.75;
    float wheels = exp(-pow((abs(lane) - 0.78) / 0.3, 2.0));
    float oil = exp(-pow(lane / 0.32, 2.0));
    float streak = texture2D(noiseMap, vec2(o / 3.0, (s + vBase * 64.0) / 61.0)).b; // stretched along the road

    if (concrete < 0.5) {
      top.color = mix(vec3(luma(top.color)), top.color, 0.5) * mix(0.34, 0.6, mid * 0.45 + big * 0.35 + small * 0.2);
      // a repaired patch in some cells, no two of the same size, most with tar round the edge
      vec2 middle = vec2(mix(1.2, 2.5, rand(id + 2.3)), (rand(id + 6.1) - 0.5) * 7.0);
      vec2 size = vec2(mix(0.4, 0.95, rand(id + 4.7)), mix(0.45, 3.6, pow(rand(id + 9.2), 2.0)));
      vec2 from = vec2(off, along - (cell + 0.5) * ${f(DAMAGE.length)}) - middle;
      from += vec2(from.y, -from.x) * (rand(id + 7.7) - 0.5) * 0.06 + (fine - 0.5) * 0.035; // cut by hand, not quite square
      float rim = 0.012 + 0.03 * smoothstep(0.35, 0.7, fine) * rand(id + 0.7);
      float has = step(rand(id + 11.3), decay * 0.75);
      float patched = has * covers(0.0, size.x, from.x, pixelO) * covers(0.0, size.y, from.y, pixelS);
      float rimmed = has * covers(0.0, size.x + rim, from.x, pixelO) * covers(0.0, size.y + rim, from.y, pixelS) - patched;
      top.color *= mix(1.0, mix(0.6, 1.12, rand(id + 12.9)), patched);
      top.lean *= 1.0 - patched * 0.35;
      top.color *= 1.0 - max(rimmed, 0.0) * 0.6;
      damage *= 1.0 - patched * 0.9; // new asphalt covers what was there
      top.color *= 1.0 + wheels * 0.13 * streak - oil * 0.2 * streak;
      top.rough = mix(0.93, 0.8, wheels * 0.6);
    } else {
      float slab = floor(s / ${f(SURFACE.slab)}) + vBase * ${f(64 / SURFACE.slab)};
      float tone = rand(vec2(slab, step(0.0, o)));
      top.color = mix(vec3(luma(top.color)), top.color, 0.45);
      top.color *= mix(vec3(0.52, 0.53, 0.5), vec3(0.8, 0.8, 0.74), tone * 0.55 + mid * 0.25 + small * 0.2);
      top.color *= 1.0 - oil * 0.24 * streak - wheels * 0.08;
      // broom marks across the lane, seen only up close
      top.color *= 1.0 + (texture2D(noiseMap, vec2(o / 2.0, s * 1.5)).a - 0.5) * 0.16 * (1.0 - smoothstep(4.0, 14.0, far));
      float toJoint = abs(fract(s / ${f(SURFACE.slab)} + 0.5) - 0.5) * ${f(SURFACE.slab)};
      float wobble = (fine - 0.5) * 0.02;
      float joint = max(covers(0.0, 0.016, toJoint + wobble, pixelS), covers(0.0, 0.014, off + wobble, pixelO));
      float sealed = step(0.45, rand(vec2(slab + floor(fract(s / ${f(SURFACE.slab)}) + 0.5), 2.0))) * covers(0.0, 0.035, toJoint + wobble * 2.0, pixelS);
      float stain = exp(-toJoint * 9.0) * (0.25 + 0.4 * small);
      top.color *= 1.0 - stain * 0.45;
      top.color = mix(top.color, vec3(0.022), max(joint, sealed) * 0.88);
      top.rough = mix(0.88, 0.72, sealed);
    }

    // tar poured into cracks, and cracks still open
    float ragged = (fine - 0.5) * 0.3 + (grain - 0.25) * 0.5; // edges follow the stones
    float distant = smoothstep(0.004, 0.02, max(pixelO, pixelS * 0.25)); // thinner than a pixel: show how much it covers
    float tar = mix(smoothstep(0.35, 0.65, damage.g + ragged * 0.6), damage.g, distant);
    top.color = mix(top.color, vec3(0.03, 0.03, 0.032), tar * 0.72);
    top.rough = mix(top.rough, 0.72, tar);
    top.lean *= 1.0 - tar * 0.6;
    float open = max(damage.r - (1.0 - decay) * 0.3, 0.0);
    float crack = mix(smoothstep(0.25, 0.8, open + ragged), open, distant) * step(0.02, open);
    top.color *= 1.0 - crack * 0.75;

    // paint, worn off where the stones stand up and where wheels cross it
    float worn = smoothstep(0.2, 0.6, fine * 0.45 + small * 0.4 + streak * 0.35 - 0.1) * 0.9 + smoothstep(0.35, 0.7, grain) * 0.18;
    worn = clamp(worn + crack + tar * 0.7, 0.0, 0.94);
    float yellow = covers(-0.115, 0.05, o, pixelO) + covers(0.115, 0.05, o, pixelO);
    float white = covers(3.22, 0.055, off, pixelO);
    top.color = mix(top.color, vec3(0.47, 0.31, 0.075) * (0.65 + grain), clamp(yellow, 0.0, 1.0) * (1.0 - worn * 0.8));
    top.color = mix(top.color, vec3(0.56, 0.55, 0.5) * (0.65 + grain), white * (1.0 - worn));
    top.rough = mix(top.rough, 0.7, clamp(yellow + white, 0.0, 1.0) * (1.0 - worn));

    // dust washed in from the edges, collecting between the wheel paths
    float dusty = smoothstep(2.5, 3.7, off + (small - 0.5) * 1.5 + (fine - 0.5) * 0.5) * 0.75;
    dusty = max(dusty, (1.0 - wheels) * smoothstep(0.55, 0.9, mid) * 0.22);
    top.color = mix(top.color, dust * (0.75 + fine * 0.5), dusty * 0.8);
    top.rough = mix(top.rough, 1.0, dusty);
    surface = blend(surface, top, paved);
  }
  // loose stones just past the edge, and the small drop they sit in
  surface.color *= 1.0 - 0.35 * covers(edge + 0.05, 0.05, off, max(pixelO, 0.06));
}
#endif
diffuseColor.rgb = surface.color;
float shine = 1.0 - surface.rough * 0.75; // grass and soil scatter light; without this the sky whitens them at low angles
`;

function groundMaterial(textures, road) {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  if (road) material.defines = { ...material.defines, ROAD: 1 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { colorMap: { value: textures.color }, dataMap: { value: textures.data }, damageMap: { value: textures.damage }, noiseMap: { value: textures.noise } });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <map_fragment>', FRAGMENT)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(surface.rough, 0.3, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(facing + surface.lean, 0.0)).xyz);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= shine;\nmaterial.specularColorBlended *= shine;\nmaterial.specularF90 = shine;');
  };
  material.customProgramCacheKey = () => (road ? 'road-strip' : 'road-ground');
  return material;
}

export const createMaterials = (textures) => ({
  road: groundMaterial(textures, true),
  ground: groundMaterial(textures, false),
  stud: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }),
});
