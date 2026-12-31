// SKELETON rider's view, to be replaced by the Cockpit builder.
export function create(ctx) {
  const { camera } = ctx;
  camera.rotation.order = 'YXZ';
  return {
    update() {
      const { view, spec } = ctx.bike;
      const side = Math.sin(view.lean) * spec.seat;
      camera.position.set(view.position.x - Math.cos(view.yaw) * side, view.position.y + Math.cos(view.lean) * spec.seat, view.position.z + Math.sin(view.yaw) * side);
      camera.rotation.set(view.pitch - 0.08, view.yaw + Math.PI, -view.lean * 0.6);
    },
  };
}
