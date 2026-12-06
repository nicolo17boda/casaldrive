export type GraphicsBackend = 'webgpu' | 'webgl';
export interface DisposableRenderer { dispose(): void }

/** A failed GPU attempt must release its canvas before the WebGL attempt. */
export async function selectRenderer<T extends DisposableRenderer>(
  webGPUAvailable: boolean,
  create: (backend: GraphicsBackend) => Promise<T>,
  signal: AbortSignal,
  onFallback: (error: unknown) => void = () => {},
): Promise<{ backend: GraphicsBackend; renderer: T }> {
  const backends: GraphicsBackend[] = webGPUAvailable ? ['webgpu', 'webgl'] : ['webgl'];
  for (const backend of backends) {
    signal.throwIfAborted();
    try {
      const renderer = await create(backend);
      if (signal.aborted) { renderer.dispose(); signal.throwIfAborted(); }
      return { backend, renderer };
    } catch (error) {
      signal.throwIfAborted();
      if (backend === 'webgl') throw error;
      onFallback(error);
    }
  }
  throw new Error('No graphics backend available');
}

/** Bounded shader preparation, cancelled when React replaces the scene. */
export function waitForRenderer(ready: Promise<unknown>, signal: AbortSignal, timeoutMs = 20000): Promise<void> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (error?: unknown) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      if (error !== undefined) reject(error); else resolve();
    };
    const abort = () => finish(signal.reason ?? new DOMException('Aborted', 'AbortError'));
    timer = setTimeout(() => finish(new Error('Graphics shader preparation timed out')), timeoutMs);
    signal.addEventListener('abort', abort, { once: true });
    if (signal.aborted) abort();
    ready.then(() => finish(), error => finish(error));
  });
}
