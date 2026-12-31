// Start, pause and finish screens over the live scene. Works by mouse, keyboard and gamepad.
import { BIKES, START } from '../bike/config.js';
import { TITLE } from './config.js';
import { BIKE_ART } from './bike-art.js';
import { createPadMenu } from './pad-menu.js';
import { finishOf, showDuration, showMinutes } from './nav.js';
import { profilePath } from './profile.js';

const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const kmh = (v) => Math.round(v * 3.6);
const km = (m) => (m / 1000).toFixed(1);

const SPECS = [
  { label: 'Top speed', unit: 'km/h', of: (b) => kmh(b.topSpeed) },
  { label: '0 to 60', unit: 's', of: (b) => b.to60 },
  { label: 'Weight', unit: 'kg', of: (b) => b.mass },
  { label: 'Engine', unit: 'cc', of: (b) => b.cc },
];
const NOTES = {
  scooter: 'Automatic and light. Runs out of breath on the climbs.',
  underbone: 'Five gears. Quick between bends and easy to place.',
  big: 'Six gears and far more pull. Heavier to turn in.',
};

function bikeCard([kind, bike]) {
  const rows = SPECS.map(({ label, unit, of }) => {
    const most = Math.max(...Object.values(BIKES).map(of));
    return `<div><dt>${label}</dt><dd><i style="width:${(of(bike) / most) * 100}%"></i></dd><dd>${of(bike)} ${unit}</dd></div>`;
  }).join('');
  return `<label class="bike"><input type="radio" name="bike" value="${kind}" />${BIKE_ART[kind]}<b>${bike.name}</b><span>${NOTES[kind]}</span><dl>${rows}</dl></label>`;
}

export function createMenu({ ctx, trip, pace, manoeuvres }) {
  const { route, settings, game } = ctx;
  const menu = $('menu');
  const form = $('start');
  const from = $('from');
  const options = $('options');
  const play = $('play');
  let startedAt = START.s;
  let started = false; // a ride is under way, so stopping means pause

  function show(screen) {
    menu.dataset.screen = screen;
    menu.hidden = false;
    $('credit').tabIndex = 0;
    const first = { start: form.querySelector('input:checked'), pause: $('resume'), finish: menu.querySelector('.screen-finish .again') }[screen];
    first?.focus();
  }

  function hide() {
    options.close();
    document.activeElement?.blur(); // riding keys are ignored while a button has the focus
    menu.hidden = true;
    $('credit').tabIndex = -1;
  }

  const chosenStart = () => Math.max(START.s, from.valueAsNumber * 1000);

  function showStart() {
    const s = chosenStart();
    const rest = finishOf(route) - s;
    const bends = manoeuvres.reduce((sum, m) => sum + (m.from >= s && m.kind !== 'finish' ? m.count ?? 1 : 0), 0);
    $('from-km').textContent = from.valueAsNumber ? `km ${from.value}` : 'the beginning';
    from.setAttribute('aria-valuetext', $('from-km').textContent);
    $('from-facts').innerHTML = `<b>${km(rest)} km</b> <b>${bends} bends</b> <b>about ${showMinutes(pace.between(s, route.length))}</b>`;
    form.querySelector('.ahead').style.clipPath = `inset(0 0 0 ${(s / route.length) * 100}%)`;
  }

  function begin(s) {
    startedAt = s;
    started = true;
    game.restart(s);
    trip.begin(ctx.bike.s);
  }

  // Building the road at a new place holds the page for a moment, so say so first.
  function beginSoon(button, s) {
    const label = button.textContent;
    button.textContent = 'Building the road';
    button.disabled = true;
    requestAnimationFrame(() => setTimeout(() => {
      button.textContent = label;
      button.disabled = false;
      begin(s);
    }));
  }

  function showPause() {
    $('pause-facts').textContent = `${km(ctx.bike.s)} km along, ${km(trip.distanceLeft)} km to go. Riding for ${showDuration(trip.stats.seconds)}.`;
    show('pause');
  }

  function showFinish() {
    started = false;
    const { seconds, metres, average, top, falls } = trip.stats;
    const rows = [['Ride time', showDuration(seconds), 'min'], ['Average speed', kmh(average), 'km/h'], ['Top speed', kmh(top), 'km/h'], ['Falls', falls, '']];
    $('finish-facts').textContent = `${km(metres)} km on the ${ctx.bike.spec.name}.`;
    $('stats').innerHTML = rows.map(([label, value, unit]) => `<div><dt>${label}</dt><dd>${value} <small>${unit}</small></dd></div>`).join('');
    show('finish');
  }

  function readOptions() {
    const ranges = { volume: settings.volume, level: settings.horizonLock };
    for (const [id, value] of Object.entries(ranges)) {
      $(id).value = Math.round(value * 100);
      $(id).previousElementSibling.lastElementChild.textContent = `${$(id).value}%`;
    }
    $('mirrors').checked = settings.mirrors;
    $('mouse').checked = settings.mouseLook;
  }

  function writeOptions() {
    settings.volume = $('volume').valueAsNumber / 100;
    settings.horizonLock = $('level').valueAsNumber / 100;
    settings.mirrors = $('mirrors').checked;
    settings.mouseLook = $('mouse').checked;
    readOptions();
  }

  function build() {
    $('wordmark').textContent = TITLE;
    $('bikes').insertAdjacentHTML('beforeend', Object.entries(BIKES).map(bikeCard).join(''));
    form.elements.bike.value = ctx.bike.kind;
    const profile = profilePath(route);
    $('profile').setAttribute('viewBox', profile.viewBox);
    $('profile').querySelectorAll('path').forEach((path) => path.setAttribute('d', profile.d));
    from.max = route.length / 1000;
    const posts = Array.from({ length: Math.ceil(route.length / 1000) }, (_, i) => `<li style="left:${(i * 1e5) / route.length}%">${i}</li>`);
    $('posts').innerHTML = posts.join('');
    showStart();
    readOptions();
  }

  build();
  form.addEventListener('change', (e) => { if (e.target.name === 'bike') ctx.bike.choose(e.target.value); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    beginSoon(play, chosenStart());
  });
  from.addEventListener('input', showStart);
  $('resume').addEventListener('click', () => game.play());
  for (const button of all('.again')) button.addEventListener('click', () => beginSoon(button, startedAt));
  for (const button of all('.back')) {
    button.addEventListener('click', () => {
      started = false;
      show('start');
    });
  }
  for (const button of all('.options')) {
    button.addEventListener('click', () => {
      readOptions(); // the L key may have changed the horizon while riding
      options.showModal();
    });
  }
  options.addEventListener('input', writeOptions);
  $('options-close').addEventListener('click', () => options.close());
  addEventListener('keydown', (e) => {
    if (game.state === 'riding' && (e.code === 'Escape' || e.code === 'KeyP')) stop();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'riding') stop(); });

  function stop() {
    game.pause();
    document.exitPointerLock?.();
  }

  createPadMenu({
    scope: () => (options.open ? options : menu.querySelector(`.screen-${menu.dataset.screen}`)),
    riding: () => game.state === 'riding',
    pause: stop,
    back: () => options.close(),
  });
  show('start');

  return {
    ready() {
      play.disabled = false;
      play.textContent = 'Ride';
    },
    state(state) {
      if (state === 'riding') {
        started = true;
        hide();
      } else if (state === 'finished') showFinish();
      else if (started) showPause();
      else show('start');
    },
  };
}
