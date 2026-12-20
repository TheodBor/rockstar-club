import assert from 'node:assert/strict';import {sendNotice,validNotice} from './notify.mjs';
assert.equal(validNotice(' '),false);assert.equal(validNotice('x'.repeat(1001)),false);
let payload;await sendNotice('fake','-123','Test',async(u,o)=>{payload=JSON.parse(o.body);return new Response('{"ok":true}')});assert.equal(payload.chat_id,'-123');assert.equal(payload.text,'ROCKSTAR CLUB • Test');await assert.rejects(sendNotice('fake','-123','Test',async()=>new Response('{"ok":false}')));await assert.rejects(sendNotice('fake','bad','Test'));console.log('6 notification checks passed');
