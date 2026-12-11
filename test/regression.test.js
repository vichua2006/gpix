const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const vm = require('node:vm');
const { extractRegion } = require('../src/main/region-extractor');

const quiet = { log() {}, warn() {}, error() {} };

function loadMainModule(name, electron, globals = {}) {
  const module = { exports: {} };
  const filename = path.resolve(__dirname, '../src/main', name);
  vm.runInNewContext(readFileSync(filename, 'utf8'), {
    __dirname: path.dirname(filename),
    require: id => id === 'electron' ? electron : require(id),
    module,
    process: { platform: 'darwin' },
    console: quiet,
    ...globals
  }, { filename });
  return module.exports;
}

function captureFixture(sources, displays = [{ id: 42 }, { id: 7 }], permission = 'granted') {
  const primary = { id: 42, bounds: { width: 100, height: 50 }, scaleFactor: 2 };
  return loadMainModule('capture.js', {
    screen: { getPrimaryDisplay: () => primary, getAllDisplays: () => displays },
    systemPreferences: { getMediaAccessStatus: () => permission },
    desktopCapturer: {
      async getSources(options) {
        assert.equal(options.thumbnailSize.width, 200);
        assert.equal(options.thumbnailSize.height, 100);
        return sources;
      }
    }
  });
}

function source(display_id, bytes = [1, 2, 3, 255]) {
  return {
    display_id,
    thumbnail: {
      isEmpty: () => bytes === null,
      getSize: scale => {
        assert.equal(scale, 1);
        return { width: 1, height: 1 };
      },
      toBitmap: options => {
        assert.equal(options.scaleFactor, 1);
        return Buffer.from(bytes);
      }
    }
  };
}

test('capture uses the primary display ID and the actual bitmap dimensions', async () => {
  const { captureScreen } = captureFixture([source('7', null), source('42')]);
  const capture = await captureScreen();
  assert.equal(capture.width, 1);
  assert.equal(capture.height, 1);
  assert.deepEqual(capture.buffer, Buffer.from([3, 2, 1, 255]));
});

test('capture only falls back to an unlabelled source on a single-display system', async () => {
  const single = captureFixture([source('')], [{ id: 42 }]);
  assert.equal((await single.captureScreen()).width, 1);
  for (const sources of [[source('7')], [source('')], [source(''), source('')]]) {
    await assert.rejects(captureFixture(sources).captureScreen(), /No capture source matches/);
  }
});

test('capture reports denied permission, empty images and malformed bitmaps', async () => {
  await assert.rejects(captureFixture([], [], 'denied').captureScreen(), {
    code: 'SCREEN_RECORDING_PERMISSION'
  });
  await assert.rejects(captureFixture([source('42', null)]).captureScreen(), /empty image/);
  await assert.rejects(captureFixture([source('42', [1])]).captureScreen(), /invalid bitmap/);
});

test('reverse drag at fractional scaling uses the release point and crops through the last pixel', () => {
  const listeners = new Map();
  const selection = [];
  const captured = [];
  const canvas = {
    width: 15,
    height: 12,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 12, height: 9 }),
    addEventListener: (name, fn) => listeners.set(name, fn),
    setPointerCapture: id => captured.push(id)
  };
  const context = vm.createContext({
    window: {
      electronAPI: {
        onScreenshotData() {},
        sendSelectionComplete: rect => selection.push({ ...rect })
      },
      addEventListener() {}
    },
    document: { getElementById: () => canvas },
    console: quiet
  });
  vm.runInContext(readFileSync(path.resolve(__dirname, '../src/renderer/overlay.js'), 'utf8'), context);
  vm.runInContext('setupInputHandlers()', context);
  listeners.get('pointerdown')({ pointerId: 1, button: 0, clientX: 13, clientY: 10 });
  listeners.get('pointermove')({ pointerId: 1, clientX: 8, clientY: 7 });
  listeners.get('pointerup')({ pointerId: 1, clientX: 4.4, clientY: 2 });
  assert.deepEqual(captured, [1]);
  assert.deepEqual(selection, [{ x: 6, y: 3, width: 9, height: 9 }]);

  const original = Buffer.from(Array.from({ length: 15 * 12 * 4 }, (_, i) => i % 251));
  const crop = extractRegion(original, 15, 12, selection[0]);
  assert.equal(crop.length, 9 * 9 * 4);
  assert.deepEqual(crop.subarray(0, 36), original.subarray((3 * 15 + 6) * 4, 4 * 15 * 4));
  assert.deepEqual(crop.subarray(-36), original.subarray((11 * 15 + 6) * 4));
});

function toastFixture(t) {
  const windows = [];
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      windows.push(this);
      this.options = options;
      this.messages = [];
      this.webContents = { send: (...args) => this.messages.push(args) };
    }
    setIgnoreMouseEvents(value) { this.ignoresMouse = value; }
    setVisibleOnAllWorkspaces(visible, options) { this.workspaces = { visible, ...options }; }
    setAlwaysOnTop(value, level) { this.level = level; }
    showInactive() { this.shown = true; }
    isDestroyed() { return !!this.destroyed; }
    destroy() {
      this.destroyed = true;
      this.emit('closed');
    }
    loadFile() { return new Promise(resolve => { this.loaded = resolve; }); }
  }

  t.mock.timers.enable({ apis: ['setTimeout'] });
  const manager = loadMainModule('toast-manager.js', {
    BrowserWindow,
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 500, y: 24, width: 1000, height: 700 } }) }
  }, { setTimeout, clearTimeout });
  return { ...manager, windows, tick: ms => t.mock.timers.tick(ms) };
}

test('macOS toast waits for load, uses the work area origin and fades after being shown', async t => {
  const { showToast, windows, tick } = toastFixture(t);
  showToast('Copied');
  const [toast] = windows;
  tick(5000);
  assert.equal(toast.shown, undefined);
  assert.equal(toast.options.type, 'panel');
  assert.equal(toast.options.backgroundColor, '#00000000');
  assert.equal(toast.options.focusable, false);
  assert.equal(toast.options.x, 830);
  assert.equal(toast.options.y, 584);
  assert.equal(toast.ignoresMouse, true);
  assert.equal(toast.workspaces.visibleOnFullScreen, true);

  toast.loaded();
  await Promise.resolve();
  assert.equal(toast.shown, true);
  assert.equal(toast.messages[0][1].message, 'Copied');
  tick(2499);
  assert.equal(toast.messages.length, 1);
  tick(1);
  assert.deepEqual(toast.messages[1], ['toast-hide']);
  tick(200);
  assert.equal(toast.isDestroyed(), true);
});

test('a replacement survives old load callbacks and the old fade deadline', async t => {
  const { showToast, closeToast, windows, tick } = toastFixture(t);
  showToast('Still loading');
  showToast('Starts fading');
  const [first, second] = windows;
  first.loaded();
  second.loaded();
  await Promise.resolve();
  assert.equal(first.shown, undefined);
  assert.equal(second.shown, true);
  tick(2500);
  assert.deepEqual(second.messages[1], ['toast-hide']);

  showToast('Replacement', 'error');
  const third = windows[2];
  third.loaded();
  await Promise.resolve();
  tick(200);
  assert.equal(second.isDestroyed(), true);
  assert.equal(third.shown, true);
  assert.equal(third.isDestroyed(), false);
  assert.equal(third.messages[0][1].type, 'error');
  closeToast();
  tick(3000);
  assert.equal(third.isDestroyed(), true);
  assert.equal(third.messages.length, 1);
});
