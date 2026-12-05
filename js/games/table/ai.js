// VAZEDGAME — asks the computer for a move: in a module worker when
// available, otherwise on the page (after the board has been painted).

let worker = null;
let workerBroken = false;
let nextId = 1;
const waiting = new Map();

function getWorker() {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    worker.addEventListener('message', (e) => {
      const job = waiting.get(e.data.id);
      if (!job) return;
      waiting.delete(e.data.id);
      job.resolve(e.data.move);
    });
    worker.addEventListener('error', () => {
      // Module workers unsupported or blocked: answer pending jobs on the page.
      workerBroken = true;
      worker = null;
      const jobs = [...waiting.values()];
      waiting.clear();
      jobs.forEach((job) => onPage(job.args).then(job.resolve));
    });
  } catch {
    workerBroken = true;
    worker = null;
  }
  return worker;
}

async function onPage([game, state, level, seat]) {
  await new Promise((r) => setTimeout(r, 30));
  const { decide } = await import('./decide.js');
  return decide(game, state, level, seat);
}

/** Promise of the computer's move; waits at least `minMs` so moves are visible. */
export async function think(game, state, level, seat, { minMs = 450 } = {}) {
  const started = Date.now();
  const args = [game, state, level, seat];
  const w = getWorker();
  const move = w
    ? await new Promise((resolve) => {
      const id = nextId++;
      waiting.set(id, { resolve, args });
      w.postMessage({ id, game, state, level, seat });
    })
    : await onPage(args);
  const left = minMs - (Date.now() - started);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  return move;
}
