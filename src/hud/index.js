// SKELETON rider info, to be replaced by the Rider info builder.
export function create(ctx) {
  const speed = document.getElementById('speed');
  const play = document.getElementById('play');
  play.addEventListener('click', () => ctx.game.play());
  ctx.events.on('ready', () => { play.textContent = 'Ride'; });
  ctx.events.on('state', ({ state }) => { document.getElementById('menu').hidden = state === 'riding'; });
  return {
    update() {
      const { bike, route } = ctx;
      speed.textContent = `${Math.round(bike.speed * 3.6)} km/h · ${((route.length - bike.s) / 1000).toFixed(2)} km left`;
    },
  };
}
