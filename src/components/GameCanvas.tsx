import { useEffect, useRef, useState } from 'react';
import { createGameScene, type GameProps } from '../game/babylonScene';
import { EngineAudio } from '../game/engineAudio';
import { DemandRenderLoop } from '../game/renderLoop';
import { createGraphicsEngine, type GraphicsSession } from '../game/graphicsEngine';
import { selectRenderer, waitForRenderer, type GraphicsBackend } from '../game/rendererSelection';
export type { GameProps } from '../game/babylonScene';

export default function GameCanvas(props: GameProps) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const invalidate = useRef<() => void>(() => {});
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [forceWebGL, setForceWebGL] = useState(() => new URLSearchParams(window.location.search).get('renderer') === 'webgl');
  useEffect(() => {
    latest.current = props;
    invalidate.current();
  }, [props]);
  useEffect(() => {
    const element = host.current!;
    const controller = new AbortController();
    const { signal } = controller;
    let session: GraphicsSession | undefined;
    let game: ReturnType<typeof createGameScene> | undefined;
    let backend: GraphicsBackend | undefined;
    let release: (() => void) | undefined;
    const audio = new EngineAudio();
    let loop: DemandRenderLoop | undefined;
    let audioActive = false;
    let audioVolume = -1;
    setFailed(false); setLoading(true);
    const unlock = () => audio.unlock();
    const silence = () => {
      audioActive = false;
      audio.setOutput(false, latest.current.engineVolume);
    };
    const resize = () => {
      session?.engine.resize();
      invalidate.current();
    };
    const visibility = () => {
      silence();
      if (document.hidden) loop?.suspend();
      else invalidate.current();
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('blur', silence);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('resize', resize);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    const clockTimer = window.setInterval(() => { if (!document.hidden) invalidate.current(); }, 1000);
    const fail = (error: unknown) => {
      if (signal.aborted) return;
      console.error('Babylon scene rendering failed', error);
      silence(); loop?.suspend();
      if (backend === 'webgpu') setForceWebGL(true);
      else { setFailed(true); setLoading(false); }
    };
    void (async () => {
      try {
        const selected = await selectRenderer(!forceWebGL && window.isSecureContext && 'gpu' in navigator, async candidate => {
          const graphics = await createGraphicsEngine(element, candidate);
          let scene: ReturnType<typeof createGameScene> | undefined;
          try {
            signal.throwIfAborted();
            scene = createGameScene(graphics.engine, latest.current, graphics.canvas);
            await waitForRenderer(scene.scene.whenReadyAsync(true), signal);
            // Prepare and submit a complete frame before accepting this backend.
            scene.update(latest.current, 0);
            graphics.engine.beginFrame();
            try { scene.scene.render(); } finally { graphics.engine.endFrame(); }
            const readyGame = scene;
            return { graphics, game: readyGame, dispose: () => { readyGame.dispose(); graphics.dispose(); } };
          } catch (error) {
            scene?.dispose(); graphics.dispose(); throw error;
          }
        }, signal, error => console.warn('WebGPU unavailable; switching to WebGL', error));
        if (signal.aborted) { selected.renderer.dispose(); return; }
        backend = selected.backend;
        session = selected.renderer.graphics;
        game = selected.renderer.game;
        release = selected.renderer.dispose;
        loop = new DemandRenderLoop(
          frame => session!.engine.runRenderLoop(frame),
          frame => session!.engine.stopRenderLoop(frame),
          dt => {
            const current = latest.current;
            const active = !current.paused && !document.hidden && document.hasFocus();
            const audible = active && current.cameraMode !== 3;
            if (audible !== audioActive || current.engineVolume !== audioVolume) {
              audioActive = audible;
              audioVolume = current.engineVolume;
              audio.setOutput(audible, audioVolume);
            }
            if (document.hidden) return false;
            try {
              game!.update(current, dt);
              audio.update(current.vehicle.engine);
              const ready = game!.scene.isReady();
              game!.scene.render();
              return !current.paused || !ready;
            } catch (error) { fail(error); return false; }
          },
        );
        invalidate.current = () => { if (!document.hidden) loop?.wake(); };
        session.engine.onContextLostObservable.add(() => { silence(); loop?.suspend(); });
        session.engine.onContextRestoredObservable.add(() => { game?.thawMaterials(); invalidate.current(); });
        setLoading(false);
        resize();
      } catch (error) { fail(error); }
    })();
    return () => {
      controller.abort();
      invalidate.current = () => {};
      window.clearInterval(clockTimer);
      loop?.dispose();
      observer.disconnect();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('blur', silence);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('resize', resize);
      audio.dispose();
      release?.();
    };
  }, [props.city, props.vehicle, forceWebGL]);
  return <>
    <div ref={host} className="game-canvas" />
    {loading && !failed && <div className="renderer-loading" role="status">Preparazione della scena 3D…</div>}
    {failed && <div className="fatal" role="alert">Impossibile avviare la scena 3D. Verifica l'accelerazione grafica del browser e ricarica.</div>}
  </>;
}
