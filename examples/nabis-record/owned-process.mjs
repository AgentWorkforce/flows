/** Stop only a process spawned by this invocation, using its ChildProcess handle. */
export async function stopOwnedProcess(child) {
  if (!child?.pid) return 'not_started';
  if (child.exitCode !== null || child.signalCode !== null) return 'already_exited';
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.off('exit', exited);
      reject(new Error('Owned demo process did not exit within three seconds'));
    }, 3000);
    function exited() { clearTimeout(timeout); resolve(); }
    child.once('exit', exited);
    child.once('error', error => { clearTimeout(timeout); reject(error); });
    // ChildProcess.kill uses the owned process handle, never a connection-file PID.
    if (!child.kill('SIGTERM') && (child.exitCode !== null || child.signalCode !== null)) exited();
  });
  return 'terminated';
}
