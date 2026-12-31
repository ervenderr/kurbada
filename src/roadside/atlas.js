// What is where in the textures made by tools/build-roadside-textures.mjs. Leaf cells are [x, y, width, height] in
// pixels from the top left, with the stem at the bottom edge (vines are a mat seen from above).
export const ATLAS = 2048;
export const CELLS = {
  cogonA: [0, 0, 512, 512],
  cogonB: [512, 0, 512, 512],
  broad: [1024, 0, 512, 512],
  glossy: [1536, 0, 512, 512],
  feather: [0, 512, 512, 512],
  vines: [512, 512, 512, 1024],
  coconut: [1024, 512, 256, 1024],
  banana: [1280, 512, 256, 1024],
  fernA: [1536, 512, 128, 512],
  fernB: [1664, 512, 128, 512],
  culm: [1792, 512, 128, 512],
  barkPale: [1920, 512, 128, 512],
  bamboo: [1536, 1024, 512, 512],
  bougainvillea: [0, 1024, 512, 512],
  gabi: [0, 1536, 512, 512],
  barkPalm: [512, 1536, 128, 512],
  bananaStem: [640, 1536, 128, 512],
  barkDark: [768, 1536, 256, 512],
  weeds: [1024, 1536, 256, 256],
  cassava: [1280, 1536, 256, 256],
  turf: [1024, 1792, 512, 256],
  plumes: [1536, 1536, 512, 512],
};

// Building surfaces, in texture-array order. `metres` is how much wall one repeat covers.
export const SURFACE_SIZE = 512;
export const SURFACES = [
  { name: 'plain', metres: 1, rough: 0.6 },
  { name: 'concrete', photo: 'dirty_concrete', filter: 'brightness(1.25) saturate(0.6)', metres: 2.5, rough: 0.9 },
  { name: 'block', photo: 'dirty_concrete', filter: 'brightness(1.05) saturate(0.35)', blocks: true, metres: 0.8, rough: 0.95 },
  { name: 'plaster', photo: 'painted_plaster_wall', filter: 'brightness(1.35) saturate(0.2)', metres: 3, rough: 0.85 },
  { name: 'iron', photo: 'worn_corrugated_iron', filter: 'brightness(1.4) saturate(0.7)', metres: 1.6, rough: 0.5 },
  { name: 'rust', photo: 'rusty_corrugated_iron', filter: 'brightness(1.5) saturate(0.8)', metres: 1.6, rough: 0.8 },
  { name: 'wood', photo: 'wood_planks_grey', filter: 'brightness(1.4)', metres: 1.6, rough: 0.85 },
  { name: 'sawali', photo: 'bamboo_wall_02', filter: 'brightness(1.15)', metres: 2.4, rough: 0.85 },
  { name: 'bamboo', photo: 'bamboo_wall', filter: 'brightness(1.2)', metres: 1.2, rough: 0.7 },
  { name: 'nipa', photo: 'thatch_roof_angled', filter: 'brightness(1.5) sepia(0.35)', metres: 1.8, rough: 1 },
];
export const LAYER = Object.fromEntries(SURFACES.map(({ name }, i) => [name, i]));
