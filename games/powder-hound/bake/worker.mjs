// One core's share of a job started by parallel() in lib.mjs.
import { workerData } from 'node:worker_threads';

const { file, fn, rows, perRow, args, sab, next } = workerData;
const out = new Float32Array(sab);
const turn = new Int32Array(next);
const f = (await import(file))[fn];
for (let j; (j = Atomics.add(turn, 0, 1)) < rows;) f(j, args, (k, v) => (out[j * perRow + k] = v));
