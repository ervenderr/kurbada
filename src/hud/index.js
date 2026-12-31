// Rider info: the GPS while riding, and the menu around it.
import { PACE } from './config.js';
import { createGps } from './gps.js';
import { createMenu } from './menu.js';
import { createPace, createTrip, findManoeuvres } from './nav.js';

export function create(ctx) {
  const { route, settings, events, input } = ctx;
  settings.mirrors ??= true;
  settings.mouseLook ??= true;
  const pace = createPace(route);
  const manoeuvres = findManoeuvres(route);
  const trip = createTrip(route, pace);
  ctx.clock = () => trip.now; // one time of day for everything that shows it
  events.on('fall', () => trip.fall());
  const step = { fixedUpdate: (dt) => trip.step(ctx.bike.s, ctx.bike.speed, dt) };
  if (ctx.headless) return step;

  const gps = createGps({ route, manoeuvres, trip, limit: PACE.limit });
  const menu = createMenu({ ctx, trip, pace, manoeuvres });
  const { poll } = input;
  input.poll = () => {
    poll();
    if (!settings.mouseLook) input.lookX = input.lookY = 0;
  };
  let last = 'menu';
  events.on('ready', () => menu.ready());
  events.on('state', ({ state }) => {
    if (state === 'riding' && last === 'finished') trip.begin(ctx.bike.s);
    last = state;
    gps.show(state === 'riding');
    menu.state(state);
  });
  addEventListener('resize', () => gps.resize());

  return {
    ...step,
    update(dt) {
      if (ctx.game.state === 'riding') gps.update(ctx.bike, dt);
    },
  };
}
