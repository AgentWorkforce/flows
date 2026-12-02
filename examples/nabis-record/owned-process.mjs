/** Stop only a process spawned by this invocation, using its ChildProcess handle. */
export async function stopOwnedProcess(child, { graceMs = 3000, killMs = 3000 } = {}) {
  if (!child?.pid) return 'not_started';
  if (child.exitCode !== null || child.signalCode !== null) return 'already_exited';
  return await new Promise((resolve, reject) => {
    let forced = false;
    let timeout;
    function cleanup() { clearTimeout(timeout); child.off('exit', exited); child.off('error', failed); }
    function exited() { cleanup(); resolve(forced ? 'killed' : 'terminated'); }
    function failed(error) { cleanup(); reject(error); }
    child.once('exit', exited);
    child.once('error', failed);
    timeout = setTimeout(() => {
      forced = true;
      // Escalate only through this invocation's own ChildProcess handle.
      timeout = setTimeout(() => failed(new Error('Owned demo process did not exit after SIGKILL')), killMs);
      child.kill('SIGKILL');
    }, graceMs);
    // ChildProcess.kill uses the owned process handle, never a connection-file PID.
    if (!child.kill('SIGTERM') && (child.exitCode !== null || child.signalCode !== null)) exited();
  });
}
