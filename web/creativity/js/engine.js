// The engine of the page, started once, when the first figure needs it.

import { compile, start } from '../../js/engine.js';

let engine;
export const wake = () => (engine ??= compile().then(start));
