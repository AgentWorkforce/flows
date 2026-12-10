import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceFromWhoami, ownerFromRecords, pairingOwner } from './start.mjs';
test('uses the authenticated active workspace and its file namespace', () => {
 const w=workspaceFromWhoami({authenticated:true,currentWorkspace:{id:'cloud-id',relay_workspace_id:'rw_1234abcd',name:'Nabis'},user:{id:'cloud-user',email:'brian@example.test'}});
 assert.deepEqual(w,{id:'cloud-id',fileId:'rw_1234abcd',name:'Nabis',email:'brian@example.test',userId:'cloud-user'});
 assert.throws(()=>workspaceFromWhoami({authenticated:true,currentWorkspace:null}),/Sign in/);
});
test('finds one matching human email; refuses ambiguity and bots', () => {
 const a={payload:{user:'U1234',user_email:'brian@example.test'}};
 assert.equal(ownerFromRecords([a], 'BRIAN@example.test'),'U1234');
 assert.equal(ownerFromRecords([a,{payload:{user:'U5678',user_email:'brian@example.test'}}], 'brian@example.test'),undefined);
 assert.equal(ownerFromRecords([{payload:{...a.payload,user_is_bot:true}}], 'brian@example.test'),undefined);
});
test('pairing needs a fresh exact one-time code from a human in the selected channel', () => {
 const config={code:'abc123',since:1000,channelId:'C1234'};
 const m={user:'U1234',channel:'C1234',ts:'1796930294.882279',text:'local-data-pair: abc123'};
 assert.equal(pairingOwner(m,config),'U1234');
 assert.equal(pairingOwner({...m,text:'<@UBOT> '+m.text},config),'U1234');
 for(const patch of [{channel:'COTHER'},{text:'local-data-pair: wrong'},{bot_id:'B123'},{ts:'0000000000.000000'},{thread_ts:'1796930000.000000'},{edited:true}]) assert.equal(pairingOwner({...m,...patch},config),undefined);
});
