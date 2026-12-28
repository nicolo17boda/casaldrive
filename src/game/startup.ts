import { buildGameScene, type GameProps } from './babylonScene';
import type { GraphicsSession } from './graphicsEngine';
import { waitForRenderer } from './rendererSelection';

export const stages = {
  map: 'Caricamento della mappa',
  engine: 'Avvio del motore grafico',
  city: 'Costruzione di strade ed edifici',
  streets: 'Segnaletica e illuminazione',
  vehicle: 'Preparazione dell’auto',
  drive: 'Preparazione della visuale di guida',
  overview: 'Preparazione della panoramica',
};
export type StartupStage = keyof typeof stages;
export type StartupStatus = StartupStage | 'ready' | 'failed';

// A task after the next frame gives React and the browser a chance to paint
// before synchronous geometry generation occupies the main thread.
export function afterPaint() {
  return new Promise<void>(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

export async function prepareGame(
  graphics: GraphicsSession,
  initial: GameProps,
  signal: AbortSignal,
  report: (stage: StartupStage) => void,
  paint = afterPaint,
) {
  const {engine,canvas} = graphics;
  const stage = async (name: StartupStage) => {
    signal.throwIfAborted();
    report(name);
    await paint();
    signal.throwIfAborted();
  };
  const builder = buildGameScene(engine, {...initial, paused:true}, canvas);
  let step = builder.next();
  while (!step.done) {
    await stage(step.value);
    step = builder.next();
  }
  const game = step.value;
  // Driving enables local shadows, whereas the overview uses different
  // fog and clipping distances. Submit both, ending on the requested view.
  const modes = initial.cameraMode === 3 ? [0,3] : [3,initial.cameraMode];
  for (const cameraMode of modes) {
    await stage(cameraMode === 3 ? 'overview' : 'drive');
    game.update({...initial, cameraMode, paused:true}, 0);
    await waitForRenderer(game.scene.whenReadyAsync(true), signal);
    signal.throwIfAborted();
    engine.beginFrame();
    try { game.scene.render(); } finally { engine.endFrame(); }
  }
  return game;
}
