import { Engine } from '@babylonjs/core/Engines/engine';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { GraphicsBackend } from './rendererSelection';

export interface GraphicsSession {
  engine: AbstractEngine;
  canvas: HTMLCanvasElement;
  dispose(): void;
}

/** Own a canvas per attempt: a canvas locked to WebGPU cannot become WebGL. */
export async function createGraphicsEngine(host: HTMLElement, backend: GraphicsBackend): Promise<GraphicsSession> {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.setAttribute('aria-label', `CasalDrive: città 3D — Babylon.js ${backend === 'webgpu' ? 'WebGPU' : 'WebGL'}`);
  canvas.dataset.renderer = backend;
  host.appendChild(canvas);
  let engine: AbstractEngine | undefined;
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    try { engine?.dispose(); } finally { canvas.remove(); }
  };
  try {
    if (backend === 'webgpu') {
      // Keep WebGPU's engine and shaders out of the initial WebGL bundle.
      const { WebGPUEngine } = await import('@babylonjs/core/Engines/webgpuEngine');
      const gpu = new WebGPUEngine(canvas, { antialias: true, stencil: true, powerPreference: 'high-performance' });
      engine = gpu;
      const base = new URL(`${import.meta.env.BASE_URL}vendor/babylon/9.38.1/`, document.baseURI).href;
      await gpu.initAsync(
        { jsPath: `${base}glslang/glslang.js`, wasmPath: `${base}glslang/glslang.wasm` },
        { jsPath: `${base}twgsl/twgsl.js`, wasmPath: `${base}twgsl/twgsl.wasm` },
      );
    } else {
      engine = new Engine(canvas, true, { powerPreference: 'high-performance', stencil: true });
    }
    engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));
    return { engine, canvas, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
