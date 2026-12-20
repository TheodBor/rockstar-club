import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/worker.mjs';
const url='https://pilot.example/telegram/webhook';
const secret='a'.repeat(64),env={WEBHOOK_SECRET:secret};
const privateUpdate={message:{from:{id:123,is_bot:false},chat:{id:123,type:'private'},text:'/start'}};
function run(update=privateUpdate,header=secret,config=env,method='POST'){
 return worker.fetch(new Request(url,{method,headers:{'Content-Type':'application/json','X-Telegram-Bot-Api-Secret-Token':header},...(method==='POST'?{body:JSON.stringify(update)}:{})}),config,{})
}
test('verified private /start and /help offer the mini app',async()=>{
 for(const text of ['/start','/help','/start test']){
  const res=await run({message:{...privateUpdate.message,text}});assert.equal(res.status,200);const data=await res.json();assert.equal(data.method,'sendMessage');assert.equal(data.chat_id,123);assert.equal(data.reply_markup.inline_keyboard[0][0].web_app.url,'https://pilot.example/');
 }
});
test('webhook refuses invalid secrets and non-POST',async()=>{
 assert.equal((await run(privateUpdate,'')).status,403);assert.equal((await run(privateUpdate,'b'.repeat(64))).status,403);assert.equal((await run(privateUpdate,secret,{})).status,503);assert.equal((await run(privateUpdate,secret,env,'GET')).status,405);
});
test('noncommands, group chats and unrelated updates are ignored',async()=>{
 for(const update of [{message:{...privateUpdate.message,text:'hello'}},{message:{...privateUpdate.message,chat:{id:-123,type:'group'}}},{message:{...privateUpdate.message,from:{id:321}}},{message:{...privateUpdate.message,from:{id:123,is_bot:true}}},{}]){
  const res=await run(update);assert.equal(res.status,200);assert.equal(await res.text(),'');
 }
});
