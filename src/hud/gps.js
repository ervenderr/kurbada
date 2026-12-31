// The phone on the screen edge: map, next bend, climb, arrival time. Text is only touched when it changes.
import { GPS } from './config.js';
import { describe, nextManoeuvre, showDistance, showMinutes } from './nav.js';
import { profilePath } from './profile.js';
import { createMap } from './map.js';

const $ = (id) => document.getElementById(id);
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export function createGps({ route, manoeuvres, trip, limit }) {
  const map = createMap($('map'), route);
  const icon = $('turn').firstElementChild;
  const profile = profilePath(route);
  const strip = $('climb');
  strip.setAttribute('viewBox', profile.viewBox);
  strip.querySelectorAll('path').forEach((path) => path.setAttribute('d', profile.d));
  const done = strip.querySelector('.done');
  const at = {};
  let mapWait = 0;
  let textWait = 0;

  function showTurn(s) {
    const { now, then, distance, left } = nextManoeuvre(manoeuvres, s);
    const inside = distance < 5 && now.kind !== 'finish';
    setText($('turn-distance'), inside ? (now.kind === 'series' ? showDistance(left) : 'Now') : showDistance(distance));
    setText($('turn-name'), inside && now.kind === 'series' ? 'more bends' : describe(now));
    const next = then && then.from - now.to < 250 ? `then ${describe(then).toLowerCase()}` : '';
    setText($('turn-then'), next);
    if (icon.getAttribute('href') !== `#i-${now.kind}`) icon.setAttribute('href', `#i-${now.kind}`);
    $('turn').classList.toggle('right', now.side === 'right');
  }

  function showArrival(s) {
    const { secondsLeft, distanceLeft } = trip;
    setText($('eta'), clock.format(Date.now() + secondsLeft * 1000));
    setText($('eta-left'), showMinutes(secondsLeft));
    setText($('eta-distance'), `${(distanceLeft / 1000).toFixed(2)} km`);
    const share = s / route.length;
    done.style.clipPath = `inset(0 ${(1 - share) * 100}% 0 0)`;
    $('climb-at').style.left = `${share * 100}%`;
    setText($('climb-height'), `${Math.round(route.at(s, at).y)} m`);
  }

  return {
    show(on) {
      $('gps').hidden = !on;
      if (on) map.resize();
      mapWait = textWait = 0;
    },
    resize: () => map.resize(),
    update(bike, dt) {
      mapWait -= dt;
      textWait -= dt;
      if (mapWait <= 0) {
        mapWait = Math.max(0, mapWait + 1 / GPS.mapHz);
        map.draw(bike);
      }
      if (textWait > 0) return;
      textWait = 1 / GPS.textHz;
      setText($('speed'), String(Math.round(bike.speed * 3.6)));
      $('gps').classList.toggle('over', bike.speed > limit + GPS.tolerance);
      showTurn(bike.s);
      showArrival(bike.s);
    },
  };
}
