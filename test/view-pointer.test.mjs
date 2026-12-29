import test from 'node:test';
import assert from 'node:assert/strict';
import {Board} from '../src/board.mjs';
import {GridView} from '../web/view.mjs';

function fixture(withBoard = true) {
  const prior = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { observe() {} };
  function element() {
    const listeners = new Map();
    return {
      clientWidth: 400, clientHeight: 400,
      addEventListener(name, fn) { listeners.set(name, fn); },
      setPointerCapture() {},
      emit(name, input = {}) {
        const event = {button: 0, pointerId: 1, offsetX: 46, offsetY: 46, preventDefault() {}, ...input};
        listeners.get(name)?.(event);
      }
    };
  }
  const canvas = element(), map = element(), placed = [];
  let view;
  try { view = new GridView(canvas, map, {}, id => placed.push(id)); }
  finally { globalThis.ResizeObserver = prior; }
  view.redraw = () => {};
  if (withBoard) view.setBoard(new Board({rows: 8, cols: 8, k: 5}));
  return {canvas, map, placed, view};
}

test('pointer release with drag-sized displacement cannot place a stone', () => {
  const {canvas, placed} = fixture();
  canvas.emit('pointerdown');
  canvas.emit('pointerup', {offsetX: 90, offsetY: 90});
  assert.deepEqual(placed, []);
  canvas.emit('pointerdown');
  canvas.emit('pointerup', {offsetX: 48, offsetY: 46});
  assert.deepEqual(placed, [0]);
});

test('changing board invalidates the previous gesture, and cancellation does not place', () => {
  const {canvas, placed, view} = fixture();
  canvas.emit('pointerdown');
  view.setBoard(new Board({rows: 7, cols: 7, k: 5}));
  canvas.emit('pointerup');
  assert.deepEqual(placed, []);
  canvas.emit('pointerdown');
  canvas.emit('pointercancel');
  canvas.emit('pointerup');
  assert.deepEqual(placed, []);
});

test('keyboard and pointer events before board initialization are inert', () => {
  const {canvas, placed} = fixture(false);
  assert.doesNotThrow(() => canvas.emit('keydown', {key: 'ArrowRight'}));
  assert.doesNotThrow(() => canvas.emit('keydown', {key: 'Enter'}));
  assert.doesNotThrow(() => canvas.emit('wheel', {deltaY: -1}));
  canvas.emit('pointerdown');
  assert.doesNotThrow(() => canvas.emit('pointerup'));
  assert.deepEqual(placed, []);
});

test('overview padding cannot pan the board beyond its rendered bounds', () => {
  const {map, view} = fixture();
  view.mapBounds = {x: 100, y: 20, scale: 5};
  const before = [...view.origin];
  for (const [offsetX, offsetY] of [[99,35],[140,35],[110,19],[110,60]]) {
    map.emit('click', {offsetX, offsetY});
    assert.deepEqual(view.origin, before, 'click in blank overview padding must not move the board');
  }
  map.emit('click', {offsetX: 115, offsetY: 35});
  assert.notDeepEqual(view.origin, before, 'click on actual miniature board still pans');
});
