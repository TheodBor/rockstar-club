import assert from 'node:assert/strict';import {parseServer,getServer} from './connect.mjs';
assert.deepEqual(parseServer([{name:'TOLYATTI',online:'42',maxonline:'1000'}]),{server:'TOLYATTI',online:42,capacity:1000});
assert.equal(parseServer([{firstname:'TOLYATTI',online:0}]).online,0);
for(const x of [[],{},[{name:'TOLYATTI',online:null}],[{name:'TOLYATTI',online:-1}],[{name:'TOLYATTI',online:1},{name:'TOLYATTI',online:2}]])assert.throws(()=>parseServer(x));
assert.equal((await getServer(async()=>new Response(JSON.stringify([{name:'TOLYATTI',online:7}])))).online,7);
await assert.rejects(getServer(async()=>new Response('',{status:503})));
console.log('9 CONNECT checks passed');
