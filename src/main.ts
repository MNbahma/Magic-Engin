import { Game } from './application/Game';

Game.create(document.body)
  .then((game) => game.start())
  .catch((error) => {
    console.error(error);
    document.getElementById('hint')!.textContent = 'The game could not start. See the browser console.';
  });
