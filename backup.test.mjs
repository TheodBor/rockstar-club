import assert from 'node:assert/strict';import {exportDatabase} from './backup.mjs';import worker,{issueSession} from './worker.mjs';
const db={prepare:q=>({q,bind(){return this},first:async()=>({role:'member'})}),batch:async qs=>qs.map(q=>({results:[{id:1}]}))};
assert.equal((await exportDatabase(db)).tables.members[0].id,1);
await assert.rejects(exportDatabase({...db,batch:async()=>[{results:Array(10001)}]}));
const env={DB:db,APP_ORIGIN:'https://theodbor.github.io',BOT_TOKEN:'test',SESSION_SECRET:'x'.repeat(32),ALLOWED_USERS:'{"123":"founder"}'};
async function call(id){return worker.fetch(new Request('https://test.workers.dev/backup/export',{method:'POST',headers:{Origin:env.APP_ORIGIN},body:JSON.stringify({session:await issueSession(id,env.SESSION_SECRET)})}),env)}
assert.equal((await call('123')).status,200);assert.equal((await call('124')).status,403);console.log('4 backup checks passed');
