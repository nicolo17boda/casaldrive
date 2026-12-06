import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectRenderer, waitForRenderer } from '../src/game/rendererSelection';

const candidate=()=>({disposed:false,dispose(){this.disposed=true;}});
test('supported WebGPU is preferred and unsupported browsers go directly to WebGL',async()=>{
  for(const supported of [true,false]) {
    const attempts:string[]=[];
    const renderer=candidate();
    const result=await selectRenderer(supported,async backend=>{attempts.push(backend);return renderer;},new AbortController().signal);
    assert.deepEqual(attempts,[supported?'webgpu':'webgl']);
    assert.equal(result.renderer,renderer);assert.equal(renderer.disposed,false);
  }
});
test('GPU adapter or shader failure falls back once; final WebGL failure is propagated',async()=>{
  const attempts:string[]=[],failures:unknown[]=[];
  const result=await selectRenderer(true,async backend=>{attempts.push(backend);if(backend==='webgpu')throw new Error('device rejected');return candidate();},new AbortController().signal,e=>failures.push(e));
  assert.deepEqual(attempts,['webgpu','webgl']);assert.equal(failures.length,1);assert.equal(result.backend,'webgl');
  await assert.rejects(selectRenderer(true,async()=>{throw new Error('all failed');},new AbortController().signal),/all failed/);
});
test('unmount during asynchronous startup disposes a late result without starting fallback',async()=>{
  const controller=new AbortController(),renderer=candidate();let finish!:(r:typeof renderer)=>void;
  const pending=new Promise<typeof renderer>(resolve=>{finish=resolve;});
  const attempts:string[]=[];
  const result=selectRenderer(true,backend=>{attempts.push(backend);return pending;},controller.signal);
  controller.abort();finish(renderer);
  await assert.rejects(result,{name:'AbortError'});assert.equal(renderer.disposed,true);assert.deepEqual(attempts,['webgpu']);
});
test('already-aborted startup never allocates a renderer',async()=>{
  const controller=new AbortController();controller.abort();
  await assert.rejects(selectRenderer(true,async()=>{assert.fail('must not allocate');},controller.signal),{name:'AbortError'});
});
test('shader readiness can resolve, fail, time out or abort without a hanging startup',async()=>{
  const controller=new AbortController();
  await waitForRenderer(Promise.resolve(),controller.signal,100);
  await assert.rejects(waitForRenderer(Promise.reject(new Error('shader compile failed')),controller.signal,100),/shader compile failed/);
  await assert.rejects(waitForRenderer(new Promise(()=>{}),controller.signal,5),/timed out/);
  const pending=waitForRenderer(new Promise(()=>{}),controller.signal,100);controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
});
