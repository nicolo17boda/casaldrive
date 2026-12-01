import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { EngineAudio } from '../src/game/engineAudio';
import { EngineModel } from '../src/game/engineModel';

class Parameter {
  value = 0;
  setTargetAtTime(value: number) { this.value = value; }
}
class Node {
  gain = new Parameter(); frequency = new Parameter(); Q = new Parameter();
  detune = new Parameter(); playbackRate = new Parameter(); threshold = new Parameter();
  knee = new Parameter(); ratio = new Parameter(); attack = new Parameter(); release = new Parameter();
  loop = false; started = false; stopped = false;
  connect(node: Node) { return node; }
  disconnect() {}
  start() { this.started = true; }
  stop() { this.stopped = true; }
  setPeriodicWave() {}
}
class Context {
  static latest: Context;
  currentTime = 0; sampleRate = 44100; state = 'running'; destination = new Node();
  sources: Node[] = []; gains: Node[] = [];
  constructor() { Context.latest = this; }
  createGain() { const n = new Node(); this.gains.push(n); return n; }
  createDynamicsCompressor() { return new Node(); }
  createBiquadFilter() { return new Node(); }
  createOscillator() { const n = new Node(); this.sources.push(n); return n; }
  createBufferSource() { return this.createOscillator(); }
  createPeriodicWave() { return {}; }
  createBuffer(_channels: number, size: number) { return { getChannelData: () => new Float32Array(size) }; }
  async decodeAudioData() { return {}; }
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
}

test('downloaded loop follows shared engine RPM, respects mute, and all sources stop on disposal', async () => {
  const oldContext = globalThis.AudioContext, oldFetch = globalThis.fetch;
  globalThis.AudioContext = Context as unknown as typeof AudioContext;
  globalThis.fetch = async () => new Response(new ArrayBuffer(8));
  const audio = new EngineAudio();
  try {
    audio.unlock();
    await setImmediate();
    const ctx = Context.latest;
    assert.equal(ctx.sources.length, 6);
    const sample = ctx.sources.at(-1)!;
    assert.ok(sample.started && sample.loop);
    const model = new EngineModel(); model.rpm = 4800;
    audio.setOutput(true, 0.6);
    audio.update(model);
    assert.equal(sample.playbackRate.value, 4);
    assert.equal(model.rpm, 4800, 'render/audio must not advance the physical engine');
    assert.ok(ctx.gains[0].gain.value > 0);
    audio.setOutput(false, 0.6);
    assert.equal(ctx.gains[0].gain.value, 0);
    audio.setOutput(true, 0);
    assert.equal(ctx.gains[0].gain.value, 0);
    audio.dispose();
    assert.equal(ctx.state, 'closed');
    assert.ok(ctx.sources.every(n => n.stopped));
  } finally { audio.dispose(); globalThis.AudioContext = oldContext; globalThis.fetch = oldFetch; }
});

test('missing audio retains procedural synthesis; disposal during loading cannot start a late loop', async () => {
  const oldContext = globalThis.AudioContext, oldFetch = globalThis.fetch;
  globalThis.AudioContext = Context as unknown as typeof AudioContext;
  const first = new EngineAudio(), second = new EngineAudio();
  try {
    globalThis.fetch = async () => new Response(null, { status: 404 });
    first.unlock(); await setImmediate();
    assert.equal(Context.latest.sources.length, 5);
    assert.ok(Context.latest.sources.every(n => n.started));
    first.dispose();
    let resolve!: (response: Response) => void;
    globalThis.fetch = () => new Promise<Response>(done => { resolve = done; });
    second.unlock();
    const ctx = Context.latest;
    second.dispose();
    resolve(new Response(new ArrayBuffer(8)));
    await setImmediate();
    assert.equal(ctx.sources.length, 5);
    assert.ok(ctx.sources.every(n => n.stopped));
  } finally { first.dispose(); second.dispose(); globalThis.AudioContext = oldContext; globalThis.fetch = oldFetch; }
});
