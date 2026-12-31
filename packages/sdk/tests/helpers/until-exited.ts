import { readFileSync } from 'node:fs';

/**
 * Poll until `pid` is gone; give up quietly after `ms` and let the retried rm cope.
 *
 * A fixture's daemon is not our child, so there is no exit event. Removing its
 * data dir while it is still writing races it: an entry created after rm's
 * readdir fails the final rmdir with ENOTEMPTY.
 */
export async function untilExited(pid: number, ms = 10_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    try { process.kill(pid, 0); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return;
      throw error;
    }
    // Exited but never reaped (its parent is gone and nothing adopts it):
    // a zombie holds no files open.
    try { if (/^\d+ \(.*\) Z /u.test(readFileSync(`/proc/${pid}/stat`, 'utf8'))) return; } catch { /* no procfs */ }
    await new Promise(done => setTimeout(done, 25));
  }
}
