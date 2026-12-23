import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pickGrab } from '../public/js/input.js';
import { GRABS } from '../public/js/game.js';
import { clock, nth } from '../public/js/modes.js';
import { openSave } from '../public/js/save.js';
import { RUNS } from '../public/js/data.js';
import { unpack } from '../public/js/files.js';

const root = new URL('../public/', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const store = (text) => ({
  text,
  getItem() {
    return this.text;
  },
  setItem(k, v) {
    this.text = v;
  },
});

test('results: the best is kept, the medal never gets worse', () => {
  const box = store(null);
  const S = openSave(box);
  assert.equal(S.result('ember', 'race', 140, 1, true).first, true);
  assert.equal(S.result('ember', 'race', 150, 0, true).better, false);
  assert.equal(S.result('ember', 'race', 130, 3, true).better, true);
  S.result('ember', 'race', 160, 1, true);
  assert.deepEqual(openSave(box).d.best['ember.race'], { v: 130, m: 3 });
  assert.equal(openSave(box).medals(), 1);
  assert.equal(S.open('hound'), true);
  assert.equal(S.open('gold'), false);
});

test('a broken or strange save does no harm', () => {
  for (const text of ['', '{', 'null', '7', '[]', '{"best":7,"set":null}', '{"best":{"x":null}}']) {
    const S = openSave(store(text));
    assert.equal(S.medals(), 0);
    assert.equal(S.d.set.shake, true);
    assert.ok(RUNS.some((r) => r.id === S.d.run));
  }
  const shut = {
    getItem() {
      throw new Error('no');
    },
    setItem() {
      throw new Error('no');
    },
  };
  assert.doesNotThrow(() => openSave(shut).keep());
});

test('every way the thumb points picks a grab that exists', () => {
  const got = new Set();
  for (let a = 0; a < 6.28; a += 0.1)
    for (const r of [0, 0.5, 1]) got.add(pickGrab(Math.cos(a) * r, Math.sin(a) * r));
  for (const g of got) assert.ok(GRABS[g], g);
  assert.equal(got.size, Object.keys(GRABS).length);
});

test('times and places read well', () => {
  assert.equal(clock(65.04), '1:05.0');
  assert.equal(clock(125.5), '2:05.5');
  assert.deepEqual([1, 2, 3, 4].map(nth), ['st', 'nd', 'rd', 'th']);
});

test('every run has a light of its own', async () => {
  // (three.js comes from the page; the numbers can be read without it)
  globalThis.THREE = new Proxy({}, { get: () => class {} });
  const { LOOKS } = await import('../public/js/light.js');
  for (const r of RUNS) assert.ok(LOOKS[r.look || r.id], r.id);
});

test('the page has everything the code asks for', () => {
  const html = read('index.html');
  const js = ['main.js', 'input.js'].map((f) => read(`js/${f}`)).join('\n');
  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
  const asked = [...js.matchAll(/(?:\$|on|getElementById)\('([A-Za-z]+)'/g)].map((m) => m[1]);
  assert.ok(asked.length > 30);
  for (const id of asked) assert.ok(ids.has(id), id);
  // it is served from a folder of the lobby too, so nothing may start with a slash
  assert.ok(!/(?:src|href)="\/(?!\/)/.test(html));
  for (const [, f] of html.matchAll(/(?:src|href)="((?!https?:)[^"#]+\.(?:js|css|png|webmanifest))/g))
    assert.ok(existsSync(new URL(f, root)), f);
});

test('the sculptures are whole', () => {
  for (const f of readdirSync(new URL('assets/', root)).filter((n) => n.endsWith('.bin'))) {
    const b = gunzipSync(readFileSync(new URL(`assets/${f}`, root)));
    const all = unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    const names = Object.keys(all);
    assert.ok(names.length > 5, f);
    for (const n of names.filter((k) => k.endsWith('.idx'))) {
      const { data } = all[n];
      const pos = all[n.replace(/idx$/, 'pos')];
      let top = 0;
      for (const i of data) if (i > top) top = i;
      assert.ok(data.length % 3 === 0 && top < pos.data.length / 3, `${f} ${n}`);
    }
  }
});
