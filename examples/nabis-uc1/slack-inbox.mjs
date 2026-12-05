import { randomUUID } from 'node:crypto';
import { link, mkdir, open, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { EVENT_ID } from './contracts.ts';

export async function createInbox(directory, deliver, { retryMs = 2000 } = {}) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  let queue = Promise.resolve();
  const scheduled = new Set();
  const accepting = new Map();

  function schedule(path, callback) {
    if (scheduled.has(path)) return;
    scheduled.add(path);
    queue = queue.then(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt) await delay(retryMs);
        const delivered = await deliver(callback).catch(() => false);
        if (delivered) {
          await unlink(path);
          return;
        }
      }
      console.error(`UC1 kept ${callback.event_id} in the inbox. Restart the listener with the same UC1_STATE_DIR to replay it.`);
    }).catch(() => {
      console.error(`UC1 could not finish ${callback.event_id}. Its inbox record is available for replay.`);
    }).finally(() => scheduled.delete(path));
  }

  async function persist(path, callback) {
    const temporary = join(directory, `.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(callback), { flag: 'wx', mode: 0o600, flush: true });
      try {
        await link(temporary, path);
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        callback = JSON.parse(await readFile(path, 'utf8'));
      }
    } finally {
      await rm(temporary, { force: true });
    }
    const directoryHandle = await open(directory, 'r');
    try { await directoryHandle.sync(); }
    finally { await directoryHandle.close(); }
    schedule(path, callback);
  }

  return {
    async accept(callback) {
      if (!EVENT_ID.test(callback.event_id)) throw new Error('Invalid UC1 callback ID.');
      const path = join(directory, `${callback.event_id}.json`);
      if (scheduled.has(path)) return;
      const writing = accepting.get(path) ?? persist(path, callback).finally(() => accepting.delete(path));
      accepting.set(path, writing);
      await writing;
    },
    async replay(validate) {
      const events = [];
      for (const filename of await readdir(directory)) {
        if (!filename.endsWith('.json') || !EVENT_ID.test(filename.slice(0, -5))) continue;
        const path = join(directory, filename);
        const callback = validate(JSON.parse(await readFile(path, 'utf8')));
        if (callback && filename === `${callback.event_id}.json`) events.push({ path, callback });
      }
      events.sort((left, right) => left.callback.event.ts.localeCompare(right.callback.event.ts));
      for (const { path, callback } of events) schedule(path, callback);
    },
    drain: () => queue,
  };
}
