// SKELETON road and ground, to be replaced by the Road builder.
import * as THREE from 'three';

export function create(ctx) {
  const { route, scene, streamer } = ctx;
  const { grid } = route;
  const ground = new THREE.PlaneGeometry((grid.cols - 1) * grid.dx, (grid.rows - 1) * grid.dz, grid.cols - 1, grid.rows - 1).rotateX(-Math.PI / 2);
  ground.translate(grid.x + ((grid.cols - 1) * grid.dx) / 2, 0, grid.z + ((grid.rows - 1) * grid.dz) / 2);
  const p = ground.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, route.groundHeight(p.getX(i), p.getZ(i)) - 1.5);
  ground.computeVertexNormals();
  const land = new THREE.Mesh(ground, new THREE.MeshStandardMaterial({ color: 0x4d6632, roughness: 1 }));
  land.receiveShadow = true;
  scene.add(land);

  const asphalt = new THREE.MeshStandardMaterial({ color: 0x4a4a4c, roughness: 0.9 });
  streamer.add({
    name: 'road',
    *build({ from, to }) {
      const position = [];
      const index = [];
      const q = {};
      for (let s = from; s <= to + 0.01; s += 2) {
        for (const side of [-1, 1]) {
          route.place(Math.min(s, to), side * route.halfWidth, q);
          position.push(q.x, q.y, q.z);
        }
        const n = position.length / 3;
        if (n > 2) index.push(n - 4, n - 3, n - 2, n - 3, n - 1, n - 2);
      }
      yield;
      const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const object = new THREE.Mesh(geometry, asphalt);
      object.receiveShadow = true;
      return { object, dispose: () => geometry.dispose() };
    },
  });
  return {};
}
