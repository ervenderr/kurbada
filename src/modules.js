// Every module, in the order they run. Order matters: each uses what the earlier ones put in ctx.
import { create as road } from './road/index.js';
import { create as roadside } from './roadside/index.js';
import { create as bike } from './bike/index.js';
import { create as traffic } from './traffic/index.js';
import { create as cockpit } from './cockpit/index.js';
import { create as hud } from './hud/index.js';
import { create as audio } from './audio/index.js';

export const MODULES = [road, roadside, bike, traffic, cockpit, hud, audio];
