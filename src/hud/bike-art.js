// Side views for the menu, facing right, 0.11 units per millimetre of the real bike, ground at 124.
// Drawn from the published sizes and the outline of each bike; no maker's artwork or badge.
const wheel = (x, r, tyre) => `<circle cx="${x}" cy="${124 - r}" r="${r - tyre / 2}" stroke-width="${tyre}" /><circle class="hub" cx="${x}" cy="${124 - r}" r="${r * 0.2}" />
  <path class="spokes" d="M${x} ${124 - r * 1.75}v${r * 1.5}M${x - r * 0.72} ${124 - r * 1.22}l${r * 1.44} ${r * 0.44}M${x + r * 0.72} ${124 - r * 1.22}l${-r * 1.44} ${r * 0.44}" />`;
const draw = (wheels, body) => `<svg viewBox="0 0 256 128" aria-hidden="true">${wheels}${body}</svg>`;

export const BIKE_ART = {
  // V-shaped apron with a slim low headlight, flat raised floor, 14-inch wheels, upswept silencer
  scooter: draw(wheel(50, 27.5, 9) + wheel(191, 27.5, 8), `
    <path class="line" d="M174 62l17 34M166 20l-6-13" />
    <path class="engine" d="M62 88l38-6 12 10-4 14-44 2z" />
    <path class="body" d="M14 40l12-6 78 8 10 8 6 26 30 2 8-14 4-36 8-6 32 28-10 12-10 6-8 26-10 8h-46l-16-18-34-14-34-16z" />
    <path class="body" d="M160 88q8-22 30-23 22 2 30 22l-7 1q-10-15-25-15-14 1-21 16z" />
    <path class="body" d="M148 16l18-6 10 6 2 11-18 3z" />
    <path class="seat" d="M18 34q12-9 30-6l22 2q24 0 38 8l2 8-34 0-50-6z" />
    <path class="dark" d="M176 36l22 13-7 6-13-8zM118 80h34l-2 6h-28zM60 62l46 4 8 24-22-10z" />
    <path class="engine" d="M22 82l50 12q7 2 6 8-2 5-9 4L20 96q-6-3-5-8 2-6 7-6z" />
    <path class="line" d="M152 21l-12-3" /><ellipse class="seat" cx="157" cy="7" rx="8" ry="5" />`),
  // no tank: a low spine between a narrow bar and a slim upswept tail, thin 17-inch wheels, long thin silencer
  underbone: draw(wheel(46, 30.5, 6.5) + wheel(187, 30.5, 6), `
    <path class="line" d="M161 34l26 59M46 93l54-8" />
    <path class="engine" d="M94 66l42-6 12 22-8 24H98l-10-14z" />
    <path class="body" d="M4 30l16-4 60 14q16 8 30 6 24-2 40-20l14 2 2 14-14 20-8 32-10 10-6-2 2-28-24-10-26 6-18-14-36-14z" />
    <path class="body" d="M158 80q8-22 28-23 14 0 24 12l-6 1q-9-7-19-6-14 2-20 17z" />
    <path class="body" d="M146 12l18 0 16 14-6 8-22-6z" />
    <path class="seat" d="M10 27q12-7 32-5 26 2 44 16l16 7-18 2-32-12z" />
    <path class="dark" d="M162 20l15 6-4 5-12-4zM112 52l28-8-4 12-14 6z" />
    <path class="engine" d="M4 70l66 26 34 10-2 7-38-8L2 80q-3-6 2-10z" />
    <path class="line" d="M150 17l-14 0M154 12l-4-7" /><ellipse class="seat" cx="147" cy="5" rx="7" ry="4" />`),
  // broad tank, trapezoid headlight under a small visor, thick upside-down fork, split seat, short fat silencer
  big: draw(wheel(46, 33.5, 14) + wheel(206, 32, 11), `
    <path class="fork" d="M179 26l27 66" />
    <path class="line" d="M46 90l56-10" />
    <path class="engine" d="M100 54h62l6 14-14 34-14 8h-36l-10-20z" />
    <path class="dark" d="M108 60h42l-6 12h-36zM150 74h12l-9 22h-12z" />
    <path class="body" d="M98 42l12-20q8-10 28-10 22 0 36 12l8 12-4 14-10 22-12-2 2-14-18-10-32 2z" />
    <path class="body" d="M10 24l46 6 44 16 4 14-22 4-28-18-42-14z" />
    <path class="body" d="M172 82q8-24 36-25 16 1 24 14l-6 2q-8-8-20-8-18 2-26 18z" />
    <path class="seat" d="M8 21q24-6 46 5l4 7-42-4zM60 32q10 7 24 6l16 2 2 8-22 0-20-9z" />
    <path class="body" d="M184 24l20 4 4 18-18 6-8-12z" />
    <path class="dark" d="M192 30l9 2 3 12-9 3z" />
    <path class="seat" d="M180 22l4-13 6 1 10 15z" />
    <path class="engine" d="M150 104l-52 6-6 4-34-4q-8-3-6-13 2-10 10-11l32 8 8 6 40-4z" />
    <path class="dark" d="M54 92l8 1v5l-9-1zM53 100l9 1v5l-8-2z" />
    <path class="line" d="M178 16l-18-6M174 14l-4-9" /><ellipse class="seat" cx="167" cy="5" rx="8" ry="4.5" />`),
};
