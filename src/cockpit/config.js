// The rider's view and what is drawn around it. Model frame: origin on the ground under the rider's head,
// +Z forward, +Y up and +X to the LEFT (so the game's right is -X).
export const CAMERA = {
  back: 0.1, // metres the eyes sit behind the bike's own position
  pitch: -0.17, // looking slightly down the road
  bendTime: 1.15, // seconds ahead the head turns towards
  bendMin: 9, // metres
  bendMax: 32,
  bendShare: 0.55, // share of that angle the head covers
  bendLimit: 0.42,
  turnRate: 3.2, // 1/s, how fast the head follows
  rollRate: 9,
  yawRate: 14, // 1/s, how fast the view takes over a sudden change in the bike's turning
  sway: 0.0105, // metres of head movement per m/s² of acceleration
  swayLimit: 0.06,
  nod: 0.0035, // radians per m/s²
  swayRate: 4,
  shake: 0.0011, // metres at full speed
  widen: 7, // degrees of extra view at 40 m/s
  look: { mouse: 0.0022, pad: 1.5, yaw: 1.7, up: 0.6, down: 0.85, hold: 0.7, back: 3.5 },
  fall: { height: 0.42, aside: 0.95, behind: 0.5, roll: 0.8, pitch: -0.1, rate: 7.5 },
  jump: 45, // metres between two frames that mean a restart elsewhere: the view cuts there at once
  step: 0.2, // metres more than it can ride: a smaller one, such as the reset key
  turned: 0.5, // radians the reset key turns the bike by after which the view cuts instead of turning along
  twist: 1.2, // rad/s the turn rate changes by in one frame only when knocked or reset, which glides too
  glide: [0.9, 0.02], // seconds, and more per metre: a fall can end far from the lane
  clear: 0.35, // metres a glide stays above the ground
  bodyBack: 0.7, // share of the glide up from a fall after which the rider sees arms and body again
};
export const CHASE = { back: 3.3, up: 1.75, ahead: 5, rate: 5, lean: 0.12 };

export const MIRRORS = { width: 320, height: 208, rate: 24, fov: 26, far: 900 }; // rate is pictures per second for each mirror
export const SELF_SHADOW = { size: 1024, half: 0.85, softness: 1.3 };
export const SKIN = { hand: 0.0046, body: 0.0155, panel: 0.0095, cheapHand: 0.0095, cheapBody: 0.045 }; // metres between points of the rider's surface
export const FUEL = { full: 0.82, range: 260000 }; // share of a tank at the start, metres per tank

// graphic: colour of the stripes on the rider's helmet.
// Where each bike's parts sit, from the real bikes' wheelbase, tyre sizes, width and height. axle: height is the wheel
// radius, the mean of the two tyres. grip: middle of the left grip. Idle and redline are estimates; max is the end of the scale.
export const RIGS = {
  scooter: { // Honda Click125
    grip: { x: 0.262, y: 0.99, z: 0.4, sweep: 0.3, drop: 0.07 },
    steer: { y: 0.98, z: 0.5, rake: 0.46 },
    wheels: { radius: 0.255, front: 0.86, rear: -0.42, frontWidth: 0.08, rearWidth: 0.09, rim: 0.182, style: 'mag' },
    lever: { left: 0xaab0b4, right: 0xaab0b4 },
    mirror: { at: [0.36, 1.19, 0.5], size: [0.07, 0.041], shape: 3, skew: 0.2 },
    hip: [0.1, 0.86, -0.17], knee: [0.17, 0.76, 0.27], foot: [0.13, 0.36, 0.26], toe: [0.14, 0.35, 0.43],
    rpm: { idle: 1700, red: 9500, max: 10000 },
    paint: 0xdcdcd8, coat: 1, glove: 0x85898c, jacket: 0x4a5560, graphic: 0x24282c, // pearl white
  },
  underbone: { // Suzuki Raider R150 Fi
    grip: { x: 0.262, y: 0.955, z: 0.42, sweep: 0.26, drop: 0.1 },
    steer: { y: 0.94, z: 0.515, rake: 0.45 },
    wheels: { radius: 0.284, front: 0.88, rear: -0.4, frontWidth: 0.07, rearWidth: 0.08, rim: 0.222, style: 'mag' },
    lever: { left: 0xaab0b4, right: 0xaab0b4 },
    mirror: { at: [0.35, 1.15, 0.52], size: [0.068, 0.036], shape: 3.4, skew: 0.28 },
    hip: [0.1, 0.87, -0.2], knee: [0.17, 0.68, 0.2], foot: [0.17, 0.32, -0.02], toe: [0.18, 0.3, 0.16],
    rpm: { idle: 1500, red: 11500, max: 13000 },
    paint: 0x0f3fa6, coat: 1, glove: 0x1d4c9c, jacket: 0x4a4d52, graphic: 0xd9dee2, // metallic blue
  },
  big: { // Kawasaki Dominar 400
    grip: { x: 0.334, y: 1.05, z: 0.45, sweep: 0.3, drop: 0.05 },
    steer: { y: 1.02, z: 0.63, rake: 0.43 },
    wheels: { radius: 0.3, front: 0.993, rear: -0.46, frontWidth: 0.11, rearWidth: 0.15, rim: 0.217, style: 'mag5' },
    lever: { left: 0xaab0b4, right: 0xaab0b4 },
    mirror: { at: [0.405, 1.225, 0.55], size: [0.066, 0.042], shape: 3.2, skew: 0.24 },
    hip: [0.12, 0.9, -0.22], knee: [0.24, 0.72, 0.2], foot: [0.21, 0.36, -0.1], toe: [0.22, 0.33, 0.08],
    rpm: { idle: 1500, red: 9500, max: 11000 },
    paint: 0x54585d, coat: 0.35, glove: 0x4b4d50, jacket: 0x33363a, graphic: 0xb4babf, // matte charcoal
  },
};
