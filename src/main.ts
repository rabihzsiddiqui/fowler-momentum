import './style.css';
import './hud.css';
import './menu.css';
import { loadKestrel } from './anim/kestrel';
import { C, startHandheld } from './config';
import { loadBinds } from './core/bindings';
import { learnKeyboard } from './core/keycaps';
import { handheld, mayTurn } from './core/screen';
import { Game } from './game';
import { loadSkins } from './level/textures';
import { drawn, failLoading, showLoading, uncover, waitToEnter } from './loading';
import { keepOffline } from './offline/offline';
import { loadTuning, saveTuning } from './tuning';
import { VERSION } from './version';

const version = document.createElement('div');
version.className = 'version';
version.textContent = `Version ${VERSION}`;
document.body.append(version);

// Before anything reads the config.
if (handheld()) startHandheld();
loadTuning();
loadBinds();
void learnKeyboard();
document.documentElement.classList.toggle('upright', !mayTurn());

/** Where the wing on the loading screen stands when her model has arrived, when the stone is made, and when the map is built. */
const MODEL = 0.55;
const STONE = 0.75;
const BUILT = 0.92;

try {
  const query = new URLSearchParams(location.search);
  let [model, stone] = [0, 0];
  const show = () => showLoading(MODEL * model + (STONE - MODEL) * stone, model < 1 ? 'Loading Kestrel' : 'Cutting the stone');
  show();
  const [kestrel, skins] = await Promise.all([
    loadKestrel((share) => {
      model = share;
      show();
    }),
    loadSkins((share) => {
      stone = share;
      show();
    }),
  ]);
  showLoading(STONE, 'Building the map');
  await drawn();
  const game = new Game(document.querySelector<HTMLCanvasElement>('#view')!, kestrel, skins);
  (window as unknown as { game: Game }).game = game;
  // For tests: `?manual` hands them the clock, `?play` starts without the way in through the menu's door.
  if (query.has('manual')) uncover();
  else if (query.has('play')) {
    game.start();
    uncover();
  } else {
    showLoading(BUILT, 'Building the map');
    await drawn();
    game.wait();
    game.start();
    await game.settled();
    if (C.look.optimize) await game.optimize(BUILT);
    keepOffline();
    await waitToEnter(
      C.look.optimize
        ? null
        : () => {
            // From now on it happens by itself.
            C.look.optimize = true;
            saveTuning();
            return game.optimize();
          },
    );
    uncover();
    game.resume();
  }
} catch (error) {
  failLoading(error);
  throw error;
}
