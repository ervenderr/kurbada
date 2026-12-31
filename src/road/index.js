// Draws the road and the ground. A simple version of the whole road is always there; the streamer adds a detailed one
// around the bike, which takes its place while it is shown.
import * as THREE from 'three';
import { CHUNK } from '../config.js';
import { COLUMNS } from './profile.js';
import { createMaterials } from './material.js';
import { buildFar, buildGround, buildStrip, buildStuds, divide, run } from './mesh.js';
import { loadTextures } from './textures.js';

const FAR_COLUMNS = COLUMNS.map((_, i) => i).filter((i) => ![1, 4, 6, 8].includes(i));

function toMesh({ x, z, index, position, normal, extra }, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  for (const [name, values] of Object.entries(extra)) geometry.setAttribute(name, new THREE.BufferAttribute(values, values.length / (position.length / 3)));
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, 0, z);
  mesh.receiveShadow = true;
  mesh.updateMatrixWorld();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export async function create(ctx) {
  if (ctx.headless) return {};
  const { route, scene, streamer } = ctx;
  const materials = createMaterials(await loadTextures(ctx));
  const chunks = divide(route, CHUNK.length);

  for (const block of buildFar(route)) if (block?.index.length) scene.add(toMesh(block, materials.ground));
  const simple = chunks.map(({ from, to, squares }) => {
    const group = new THREE.Group();
    group.add(toMesh(run(buildStrip(route, from, to, { every: 2, columns: FAR_COLUMNS })), materials.road), toMesh(run(buildGround(route, squares, 2)), materials.ground));
    scene.add(group);
    return group;
  });

  streamer.add({
    name: 'road',
    *build({ index }) {
      const { from, to, squares } = chunks[index];
      const strip = yield* buildStrip(route, from, to);
      yield;
      const ground = yield* buildGround(route, squares, 1);
      yield;
      const studs = buildStuds(route, from, to);
      yield;
      const object = new THREE.Group();
      object.add(toMesh(ground, materials.ground), toMesh(strip, materials.road), toMesh(studs, materials.stud));
      object.children[0].castShadow = true; // banks shade the road
      const show = (on) => {
        object.visible = on;
        simple[index].visible = !on;
      };
      return {
        object,
        setNear: show,
        dispose() {
          show(false);
          for (const mesh of object.children) mesh.geometry.dispose();
        },
      };
    },
  });
  return {};
}
