import './style.css';
import { loadKestrel } from './anim/kestrel';
import { startHandheld } from './config';
import { handheld } from './core/screen';
import { Game } from './game';
import { loadSkins } from './level/textures';

const status = document.querySelector<HTMLElement>('#status')!;

// Before anything reads the config, and before the tuning that was saved on this device is loaded.
if (handheld()) startHandheld();

try {
  const [kestrel, skins] = await Promise.all([loadKestrel(), loadSkins()]);
  const game = new Game(document.querySelector<HTMLCanvasElement>('#view')!, kestrel, skins);
  (window as unknown as { game: Game }).game = game;
  status.remove();
  // `?manual` hands the clock to a test script.
  if (!new URLSearchParams(location.search).has('manual')) game.start();
} catch (error) {
  status.textContent = `Could not start: ${error instanceof Error ? error.message : String(error)}`;
  throw error;
}
