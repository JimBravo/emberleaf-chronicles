import '@fontsource/press-start-2p/index.css';
import './style.css';
import { Game } from './game/engine.js';

function boot() {
  const canvas = document.getElementById('game');
  if (!canvas) return;
  const game = new Game(canvas);
  game.init();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
