// Fixed-timestep accumulator: riding and traffic always advance in equal steps, whatever the frame rate.
export function createLoop({ step, maxSteps, fixedUpdate, update }) {
  let accumulator = 0;
  return function frame(dt) {
    accumulator = Math.min(accumulator + dt, step * maxSteps);
    // the epsilon keeps float error from dropping a step that is exactly due
    while (accumulator >= step - 1e-9) {
      fixedUpdate(step);
      accumulator = Math.max(0, accumulator - step);
    }
    update(dt, accumulator / step);
  };
}
