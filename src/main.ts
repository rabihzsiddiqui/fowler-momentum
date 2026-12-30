import './style.css';
import { Game } from './game';

const game = new Game(document.querySelector<HTMLCanvasElement>('#view')!);
(window as unknown as { game: Game }).game = game;
// `?manual` hands the clock to a test script.
if (!new URLSearchParams(location.search).has('manual')) game.start();
