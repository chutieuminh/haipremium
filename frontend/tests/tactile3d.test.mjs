import test from 'node:test';
import assert from 'node:assert/strict';
import { createMicroTiltHandlers } from '../src/shared/utils/tactile3d.js';

test('pointer moves coalesce into one frame and pending work cancels on leave', () => {
  const frames = new Map(); let id = 0, reads = 0;
  globalThis.window = {
    requestAnimationFrame: fn => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: key => frames.delete(key),
    matchMedia: () => ({ matches: false }),
  };
  try {
    const el = { isConnected: true, getAttribute: () => null, getBoundingClientRect: () => { reads++; return {left:0,top:0,width:100,height:100}; }, classList:{remove(){},add(){}},style:{setProperty(){},transform:''} };
    const h = createMicroTiltHandlers();
    const move = x => h.onPointerMove({currentTarget:el,pointerType:'mouse',clientX:x,clientY:50});
    move(20); move(70); move(100);
    assert.equal(frames.size,1);
    const [key,fn] = frames.entries().next().value; frames.delete(key); fn();
    assert.equal(reads,1);
    assert.match(el.style.transform,/rotateY\(3\.20deg\)/);
    move(25); h.onPointerLeave({currentTarget:el});
    assert.equal(frames.size,0);
    assert.equal(el.style.transform,'');
  } finally { delete globalThis.window; }
});
