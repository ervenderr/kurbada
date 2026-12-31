// Two extra pictures drawn before each frame: the cockpit seen from the sun, for the shadows its parts throw on each
// other, and the road behind for the mirrors.
import * as THREE from 'three';
import { SHADOW_ONLY } from '../core/renderer.js';
import { SUN_DIR } from '../core/sky.js';
import { TREE } from '../roadside/config.js';
import { MIRRORS, SELF_SHADOW } from './config.js';
import { SELF } from './materials.js';

const CENTRE = new THREE.Vector3(0, 0.95, 0.45); // of the shadowed box, in the bike's frame

export function createSelfShadow(renderer) {
  const { size, half } = SELF_SHADOW;
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  Object.assign(depth, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, generateMipmaps: false });
  const eye = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 4);
  eye.layers.set(SHADOW_ONLY); // the plain copies made for shadows, not the detailed parts
  const scene = new THREE.Scene(); // borrows the bike without taking it out of the real scene
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const at = new THREE.Vector3();
  SELF.map.value = depth;
  return function render(group) {
    scene.children = [group];
    at.copy(CENTRE).applyMatrix4(group.matrixWorld);
    eye.position.copy(at).addScaledVector(SUN_DIR, 2);
    eye.lookAt(at);
    eye.updateMatrixWorld();
    SELF.matrix.value.multiplyMatrices(bias, eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    SELF.on.value = 1;
  };
}

// Near trees are heavy models. Further from a point that the roadside's shaders share (uEye), flat pictures stand in for
// them. A mirror is so small that pictures do for every tree, so for its view that point moves out of reach ahead of the
// bike. Grass and bushes are cheap and stay models round the real point.
function flattenTrees(renderer, scene, eye, draw) {
  const trees = [];
  const low = [];
  let shared = null;
  for (const mesh of scene.children) {
    const uniforms = mesh.isMesh && mesh.visible && renderer.properties.get(mesh.material).uniforms;
    if (!uniforms?.uReach || !uniforms.uEye) continue;
    if (uniforms.uReach.value < TREE.reach) low.push(uniforms);
    else {
      trees.push(mesh);
      shared = uniforms.uEye;
    }
  }
  if (!shared) return draw();
  const real = { value: shared.value.clone() };
  eye.getWorldDirection(shared.value).multiplyScalar(-TREE.reach - 30).add(eye.position);
  for (const uniforms of low) uniforms.uEye = real;
  for (const mesh of trees) mesh.visible = false;
  draw();
  for (const mesh of trees) mesh.visible = true;
  for (const uniforms of low) uniforms.uEye = shared;
  shared.value.copy(real.value);
}

export function createMirrors({ renderer, scene }) {
  const { width, height, rate, fov, far } = MIRRORS;
  const eye = new THREE.PerspectiveCamera(fov, width / height, 0.4, far);
  const spread = [1, -1].map((side) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * 0.075));
  const views = [0, 1].map(() => {
    const target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4 });
    const material = new THREE.MeshBasicMaterial({ map: target.texture, color: 0xc9d2d6, fog: false });
    material.onBeforeCompile = (shader) => { // curved glass: the picture is squeezed towards the edge, which is also darker
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 off = vMapUv - 0.5;
        float r2 = dot(off, off);
        diffuseColor *= texture2D(map, 0.5 + off * (0.86 + 0.42 * r2));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.55, 0.58), 0.035) * (1.0 - smoothstep(0.17, 0.27, r2) * 0.35);`);
    };
    return { target, material };
  });
  const plain = new THREE.MeshStandardMaterial({ color: 0x8f999e, metalness: 1, roughness: 0.03 }); // cheap: reflects only the sky
  let due = 0;
  let next = 0;
  let fresh = 0; // both need a picture before they are shown

  function shoot(i, model) {
    const { target } = views[i];
    model.glass[i].getWorldPosition(eye.position);
    model.group.getWorldQuaternion(eye.quaternion).multiply(spread[i]);
    const { autoUpdate } = renderer.shadowMap;
    renderer.shadowMap.autoUpdate = false; // the frame's own shadows are good enough
    model.group.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    eye.updateMatrixWorld();
    flattenTrees(renderer, scene, eye, () => renderer.render(scene, eye));
    renderer.setRenderTarget(null);
    model.group.visible = true;
    renderer.shadowMap.autoUpdate = autoUpdate;
  }
  return {
    // One mirror at a time, each `rate` times a second.
    render(dt, model, on) {
      model.glass.forEach((mesh, i) => { mesh.material = on ? views[i].material : plain; });
      if (!on) {
        fresh = 0;
        return;
      }
      due += dt * rate * 2;
      if (due < 1 && fresh >= 2) return;
      due = Math.min(1, Math.max(0, due - 1));
      shoot(next, model);
      next = 1 - next;
      if (++fresh === 1) this.render(0, model, on);
    },
    restart() { fresh = 0; },
  };
}
