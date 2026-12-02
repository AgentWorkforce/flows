// Package an actual asciicast terminal capture as an offline HTML playback.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [input, output, useCase] = process.argv.slice(2);
assert.ok(input && output && ['UC1', 'UC2'].includes(useCase),
  'Usage: node render-cast.mjs INPUT.cast OUTPUT.html UC1|UC2');
const description = useCase === 'UC1'
  ? 'Mock Slack, model responses and approver; simulated shipment. Real local Flows journal and durable wait, answered by a fixture. Hosted execution and live Slack are unverified.'
  : 'Fixture Slack/CRM; scripted roles; real local Relay handoffs. The presenter pause is a recording cue. Hosted execution, live Slack and durable human approval are unverified.';
const [header, ...events] = readFileSync(input, 'utf8').trim().split('\n').map(JSON.parse);
assert.equal(header.version, 2);
assert.ok(events.every(e => Array.isArray(e) && typeof e[0] === 'number' && e[1] === 'o'));
const data = JSON.stringify(events).replaceAll('<', '\\u003c');
writeFileSync(output, `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Synthetic demo — recorded terminal playback</title>
<style>
body{margin:0;padding:28px;background:#101520;color:#e7edf6;font:16px system-ui,sans-serif}
main{max-width:1200px;margin:auto}h1{font-size:24px}p{color:#bcc9dd;line-height:1.5}
strong{color:#ffcc7a}button,select,input{font:inherit}button,select{padding:8px 14px;margin-right:12px}
input{width:48%;vertical-align:middle}pre{padding:22px;background:#080c13;border:1px solid #3c485f;
white-space:pre-wrap;overflow-wrap:anywhere;min-height:420px;font:15px/1.6 ui-monospace,monospace}
</style><main>
<h1>${useCase} — recorded terminal rehearsal</h1>
<p><strong>SYNTHETIC DEMO.</strong> ${description}</p>
<button id="play">Play</button><button id="restart">Restart</button>
<label>Speed <select id="speed"><option value="1">1×</option><option value="2">2×</option></select></label>
<input id="seek" aria-label="Recording position" type="range" min="0" step="0.01"><span id="time"></span>
<pre id="terminal" aria-label="Captured terminal output"></pre>
<p>Offline playback of captured command output. No Slack, CRM, Relay or Cloud connection is made by this page.</p>
<p>Text playback only, not a terminal emulator. ANSI controls are stripped; bare carriage-return overwrite output may render differently.</p>
</main><script>
const events=${data};
const duration=events.at(-1)[0];let position=0,playing=false,last=performance.now();
const screen=document.querySelector('#terminal'),play=document.querySelector('#play');
const seek=document.querySelector('#seek');seek.max=duration;
function render(){screen.textContent=events.filter(e=>e[0]<=position).map(e=>e[2]).join('')
 .replace(/\\x1b\\[[0-9;?]*[A-Za-z]/g,'').replace(/\\r/g,'');
 seek.value=position;document.querySelector('#time').textContent=' '+position.toFixed(1)+' / '+duration.toFixed(1)+'s';
 play.textContent=playing?'Pause':'Play';}
play.onclick=()=>{if(position>=duration)position=0;playing=!playing;render()};
document.querySelector('#restart').onclick=()=>{position=0;playing=true;render()};
seek.oninput=()=>{position=Number(seek.value);render()};
function tick(now){if(playing){position=Math.min(duration,position+(now-last)/1000*Number(document.querySelector('#speed').value));
 if(position>=duration)playing=false;render()}last=now;requestAnimationFrame(tick)}
render();requestAnimationFrame(tick);
</script></html>`);
console.log(`Rendered ${events.length} captured events, ${events.at(-1)[0].toFixed(3)} seconds: ${output}`);
