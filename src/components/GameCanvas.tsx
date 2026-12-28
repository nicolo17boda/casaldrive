import { FrameMonitor } from '../game/frameMonitor';
import { useEffect, useRef, useState } from 'react';
import { prepareGame, type StartupStatus } from '../game/startup';
import type { createGameScene, GameProps } from '../game/babylonScene';
import { EngineAudio } from '../game/engineAudio';
import { DemandRenderLoop } from '../game/renderLoop';
import { createGraphicsEngine, type GraphicsSession } from '../game/graphicsEngine';
import { selectRenderer, type GraphicsBackend } from '../game/rendererSelection';
export type { GameProps } from '../game/babylonScene';

export default function GameCanvas(props: GameProps & {onStatus: (status: StartupStatus) => void}) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const invalidate = useRef<() => void>(() => {});
  const [forceWebGL, setForceWebGL] = useState(() => new URLSearchParams(window.location.search).get('renderer') === 'webgl');
  useEffect(() => {
    latest.current = props;
    invalidate.current();
  }, [props]);
  useEffect(() => {
    const element = host.current!;
    const controller = new AbortController();
    const monitor=new FrameMonitor();
    const stats=document.createElement('output');
    stats.className='frame-stats';
    stats.hidden=true;
    stats.textContent='FPS · in attesa della guida';
    element.appendChild(stats);
    const toggleStats=(event:KeyboardEvent)=>{
      if(event.code!=='F3')return;
      event.preventDefault();
      if(!event.repeat)stats.hidden=!stats.hidden;
    };
    window.addEventListener('keydown',toggleStats);
    const { signal } = controller;
    let session: GraphicsSession | undefined;
    let game: ReturnType<typeof createGameScene> | undefined;
    let backend: GraphicsBackend | undefined;
    let release: (() => void) | undefined;
    const audio = new EngineAudio();
    let loop: DemandRenderLoop | undefined;
    let audioActive = false;
    let audioVolume = -1;
    const report = (status: StartupStatus) => {
      if (!signal.aborted) latest.current.onStatus(status);
    };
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
      monitor.reset();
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
      else report('failed');
    };
    void (async () => {
      try {
        const selected = await selectRenderer(!forceWebGL && window.isSecureContext && 'gpu' in navigator, async candidate => {
          report('engine');
          const graphics = await createGraphicsEngine(element, candidate);
          try {
            signal.throwIfAborted();
            const game = await prepareGame(graphics, latest.current, signal, report);
            return { graphics, game, dispose: () => { game.dispose(); graphics.dispose(); } };
          } catch (error) {
            // Engine disposal also releases any partially built scene.
            graphics.dispose();
            throw error;
          }
        }, signal, error => console.warn('WebGPU unavailable; switching to WebGL', error));
        if (signal.aborted) { selected.renderer.dispose(); return; }
        backend = selected.backend;
        session = selected.renderer.graphics;
        game = selected.renderer.game;
        release = selected.renderer.dispose;
        const original=session.engine.getHardwareScalingLevel();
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
              if(!audible || !dt)monitor.reset();
              if(audible) {
                const report=monitor.sample(performance.now());
                if(report) {
                  if(report.changed)session!.engine.setHardwareScalingLevel(original/report.scale);
                  stats.textContent=`${report.fps.toFixed(0)} FPS · P95 ${report.p95.toFixed(1)} ms · picco ${Math.round(report.worst)} ms
${report.slow} frame > 50 ms · risoluzione ${Math.round(report.scale*100)}% · ${backend}`;
                }
              }
              game!.update(current, dt);
              audio.update(current.vehicle.engine);
              const ready = !current.paused || game!.scene.isReady();
              game!.scene.render();
              return !current.paused || !ready;
            } catch (error) { fail(error); return false; }
          },
        );
        invalidate.current = () => { if (!document.hidden) loop?.wake(); };
        session.engine.onContextLostObservable.add(() => { silence(); loop?.suspend(); });
        session.engine.onContextRestoredObservable.add(() => { game?.thawMaterials(); invalidate.current(); });
        resize();
        report('ready');
      } catch (error) { fail(error); }
    })();
    return () => {
      controller.abort();
      stats.remove();
      window.removeEventListener('keydown',toggleStats);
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
  return <div ref={host} className="game-canvas" />;
}
