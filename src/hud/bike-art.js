// Side views for the menu, facing right. Wheels are shared; each bike adds its body.
const wheel = (x, r) => `<circle cx="${x}" cy="${60 - r}" r="${r}" /><circle class="hub" cx="${x}" cy="${60 - r}" r="${r * 0.28}" />`;
const draw = (wheels, body) => `<svg viewBox="0 0 128 64" aria-hidden="true">${wheels}${body}</svg>`;

export const BIKE_ART = {
  scooter: draw(wheel(24, 11) + wheel(103, 11), `
    <path class="body" d="M7 34q2-9 14-10l27-2q7 0 9 6l4 14h13q6 0 9-6L93 13l6 1-6 25q-3 12-14 12H46q-3-9-13-12-12-3-22 3-5-2-4-8z" />
    <path class="body" d="M95 34q12-2 18 9l-6 1q-6-5-14-3z" />
    <path class="seat" d="M10 23q2-5 9-5h27q7 0 9 5l-28 1z" />
    <path class="line" d="M97 14l-9-7M98 18l6 31" />`),
  underbone: draw(wheel(23, 14) + wheel(105, 14), `
    <path class="body" d="M9 26l31-3q12 0 17 7l9 4 17-19 9 1-5 22q-6 9-17 10l-22-2-10-14-26 1z" />
    <path class="body" d="M93 33q12-5 20 5l-5 1q-7-4-15-1z" />
    <path class="engine" d="M50 38h20l5 11H54z" />
    <path class="seat" d="M9 25q3-5 11-5h22q10 1 15 8l-17-3z" />
    <path class="line" d="M90 16l-9-8M92 19l13 27M23 46l28-3M55 50l-32 3" />`),
  big: draw(wheel(24, 15) + wheel(104, 15), `
    <path class="body" d="M45 26q8-14 25-13 12 1 15 9l-3 9q-12 7-25 4z" />
    <path class="body" d="M8 20l28 2 12 6-8 6q-14-1-32-14z" />
    <path class="engine" d="M47 35l32-2 5 15-8 6H52z" />
    <path class="seat" d="M7 19q14-3 24 0 8 3 17 4l-3 6q-20-2-38-10z" />
    <path class="body" d="M84 14l9 1q4 6 0 11l-8-2z" />
    <path class="line" d="M87 16l-9-7M88 18l16 27M24 45l27-5M54 54l-36-6M91 33q12-9 24 2" />`),
};
