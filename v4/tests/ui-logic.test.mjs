import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import worker from '../dist/worker.mjs';
import {database} from './d1.mjs';
import {initData,TEST_TOKEN,TEST_SECRET} from './auth-fixture.mjs';
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
// DOM stub exercises rendering strings, route switching and the real Worker API.
// This is NOT a visual/browser/Telegram WebView test.
function front(env,id,name,storage=new Map()){
 const map=new Map();
 function element(selector){if(!map.has(selector))map.set(selector,{innerHTML:'',textContent:'',hidden:false,open:false,addEventListener(){},showModal(){this.open=true},close(){this.open=false}});return map.get(selector)}
 const document={documentElement:{dataset:{}},querySelector:element,querySelectorAll:()=>[],addEventListener(){}};
 const context=vm.createContext({drawings:{},drawIcons(){},window:{Telegram:{WebApp:{initDataUnsafe:{user:{id}},initData:id?initData(id,name):''}},scrollTo(){}},document,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:(path,opt)=>worker.fetch(new Request('https://rc.example'+path,{...opt,headers:{...opt.headers,Origin:'https://rc.example'}}),env),setTimeout:(fn,delay)=>setTimeout(fn,delay).unref(),clearTimeout,AbortController,console,URL,Blob});
 const run=code=>vm.runInContext(code,context);
 const ready=vm.runInContext(source,context);return {run,ready,html:()=>element('#main').innerHTML,storage}
}
test('real built worker serves branded assets and no-cache API',async()=>{
 const env={DB:database(),BOT_TOKEN:TEST_TOKEN,SESSION_SECRET:TEST_SECRET,OWNER_TELEGRAM_ID:'100'};
 for(const path of ['/','/app.js','/style.css','/logo.webp','/drive.webp','/icons.js','/api/health']){
  const r=await worker.fetch(new Request('https://rc.example'+path),env);assert.equal(r.status,200);assert.ok((await r.arrayBuffer()).byteLength>0);
 }
 const r=await worker.fetch(new Request('https://rc.example/'),env);assert.match(r.headers.get('Content-Security-Policy'),/telegram\.org/);
});
test('frontend role screens, application approval, persistence, HTML escaping and financial privacy',async()=>{
 const env={DB:database(),BOT_TOKEN:TEST_TOKEN,SESSION_SECRET:TEST_SECRET,OWNER_TELEGRAM_ID:'100'};
 const f=front(env,100,'Owner <bad>'),g=front(env,222,'Guest');
 await Promise.all([f.ready,g.ready]);
 f.run("navigate('profile')");assert.match(f.html(),/Owner &lt;bad&gt;/);f.run("navigate('home')");assert.match(f.html(),/Быстрые действия/);assert.match(g.html(),/Подать заявку/);
 await g.run("mutate('apply',{nickname:'Alpha_Tester',note:'<x>'},'OK')");
 assert.match(g.html(),/Заявка отправлена/);
 await f.run("refresh()");f.run("navigate('more','applications')");assert.match(f.html(),/Alpha_Tester/);assert.match(f.html(),/&lt;x&gt;/);
 const id=f.run('state.applications[0].id');await f.run("mutate('application/decide',{id:"+id+",decision:'approved'},'OK')");
 assert.match(f.html(),/Новых заявок нет/);await g.run("refresh()");assert.equal(g.run('state.account.nickname'),'Alpha_Tester');
 await f.run("mutate('record',{category:'finance',title:'Private',amount:1234},'OK')");f.run("navigate('more','finance')");assert.match(f.html(),/Private/);
 await g.run("refresh()");g.run("navigate('more')");assert.doesNotMatch(g.html(),/Финансы/);
 await f.run("mutate('record',{category:'events',title:'Event <x>',amount:0},'OK')");await g.run("refresh()");g.run("navigate('activity')");assert.match(g.html(),/Event &lt;x&gt;/);
 const reload=front(env,222,'Guest',g.storage);await reload.ready;assert.equal(reload.run('state.account.nickname'),'Alpha_Tester');reload.run("navigate('profile')");assert.match(reload.html(),/Удостоверение участника/);
});
test('account switch and external-link safety: no profile from stale cache, no login loop',async()=>{
 const env={DB:database(),BOT_TOKEN:TEST_TOKEN,SESSION_SECRET:TEST_SECRET,OWNER_TELEGRAM_ID:'100'};
 const storage=new Map();
 const f=front(env,100,'Owner',storage);await f.ready;assert.equal(f.run('state.account.role'),'founder');
 const g=front(env,333,'Guest',storage);await g.ready;assert.equal(g.run('state.account.role'),'guest');assert.equal(g.run('state.account.id'),'333');
 const outside=front(env,0,'Browser',storage);await outside.ready;assert.match(outside.html(),/Открыть бота/);assert.doesNotMatch(outside.html(),/Повторить подключение/);
 assert.equal(outside.run('state'),null);assert.equal(storage.has('rockstar.rc4.session'),false);
});
test('UI handles suspended profile and server-side restoration without new registration',async()=>{
 const env={DB:database(),BOT_TOKEN:TEST_TOKEN,SESSION_SECRET:TEST_SECRET,OWNER_TELEGRAM_ID:'100'};
 env.DB.sql.exec("INSERT INTO members(nickname,telegram_id) VALUES('Ivan_Test','222')");
 const m=front(env,222,'Ivan');await m.ready;m.run("navigate('profile')");
 assert.match(m.html(),/Сообщения от бота/);
 env.DB.sql.exec('UPDATE members SET active=0');await m.run('refresh()');assert.match(m.html(),/Доступ приостановлен/);assert.doesNotMatch(m.html(),/Мои награды/);
 env.DB.sql.exec('UPDATE members SET active=1');await m.run('refresh()');assert.match(m.html(),/Мои награды/);
});
test('production Worker has no role selector, demo seed endpoint or simulated auth',async()=>{
 const src=readFileSync(new URL('../dist/worker.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(src,/site-demo:|demo-role|local-telegram|ROCKSTAR_TEST_STAND|\/api\/demo\/seed|LOCAL_TEST_TOKEN/);
 const route=await worker.fetch(new Request('https://rc.example/demo.js'),{});assert.equal(route.status,404);
});
