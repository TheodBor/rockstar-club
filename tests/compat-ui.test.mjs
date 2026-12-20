import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const files=['config.js','backup.js','telegram-identity.js','auth.js','members.js','management.js','connect.js','app.js'];
const src=files.map(f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')).join('\n;\n');
class E{
 constructor(tag){this.tagName=tag;this.children=[];this.textContent='';this.dataset={};this.style={};this.className='';this.classList={toggle(){}}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this[k]=v}
 get all(){return [this,...this.children.flatMap(x=>x.all??[])]}
}
function launch({initData='',status=200,payload={account:{id:'123',role:'member'},session:'fake-session'}}={}){
 const byId=new Map(),storage=new Map([['rockstar-v1',JSON.stringify({members:['Test_Archive'],cars:['Old car'],archive:'saved local data',property:[],money:[]})]]);
 const requests=[];let calls=0;
 const ctx=vm.createContext({
 document:{createElement:t=>new E(t),getElementById(id){if(!byId.has(id))byId.set(id,new E('div'));return byId.get(id)},body:new E('body')},
 window:{Telegram:{WebApp:{initData,ready(){},expand(){}}},scrollTo(){}},
 localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 URL,URLSearchParams,crypto:globalThis.crypto,TextEncoder,atob,AbortController,setTimeout,clearTimeout,alert(){},confirm(){return false},
 fetch:async(url,opt)=>{requests.push([url,opt]);calls++;return {ok:status===200,status,json:async()=>payload}},
 drawIcons(){},console
 });
 vm.runInContext(src,ctx);
 return {ctx,requests,storage,run:s=>vm.runInContext(s,ctx),text:()=>byId.get('content').all.map(e=>e.textContent).join(' '),node:()=>byId.get('content')};
}
let f=launch();assert.equal(f.requests.length,0);assert.match(f.text(),/Открыть бота в Telegram/);assert.ok(f.node().all.some(e=>e.href==='https://t.me/RockstarClub_BR_bot'));assert.match(f.text(),/Состав семьи/);assert.equal(f.run('verifiedAccount'),null);
f.run("go('Реестр')");assert.match(f.text(),/нужен вход/);assert.equal(f.requests.length,0);f.run("go('Локальный архив');go('Архив')");assert.equal(f.node().all.find(e=>e.tagName==='textarea').value,'saved local data');
f.run("go('CONNECT')");assert.match(f.text(),/синхронизация пока не подключена/);assert.equal(f.requests.length,0);
f=launch({initData:'SYNTHETIC_SIGNED_FIXTURE'});await new Promise(r=>setTimeout(r,0));assert.equal(f.requests.length,1);assert.equal(f.requests[0][0],'https://rockstar-club-api.theodbor.workers.dev/auth/telegram');assert.deepEqual(JSON.parse(f.requests[0][1].body),{initData:'SYNTHETIC_SIGNED_FIXTURE'});assert.match(f.text(),/Доступ подтверждён/);assert.equal(f.run('verifiedAccount.role'),'member');assert.equal(f.storage.size,1);f.run("go('Аккаунт')");assert.match(f.text(),/Telegram ID: 123/);f.run('signOut()');assert.equal(f.run('verifiedAccount'),null);assert.equal(f.run('sessionToken'),null);assert.equal(f.requests.length,1);
f=launch({initData:'TEST',status:401,payload:{error:'Откройте Mini App заново.'}});await new Promise(r=>setTimeout(r,0));assert.match(f.text(),/Сервер клуба не подтвердил вход/);assert.equal(f.run('verifiedAccount'),null);assert.equal(f.requests.length,1);f.run("go('Аккаунт')");assert.match(f.text(),/Локальный профиль/);assert.match(f.text(),/RC-AUTH-401/);assert.ok(f.node().all.some(e=>e.placeholder==='Имя_Фамилия'));const nick=f.node().all.find(e=>e.placeholder==='Имя_Фамилия');nick.value='Test_Player';f.node().all.find(e=>e.tagName==='form').onsubmit({preventDefault(){}});assert.equal(f.storage.get('rc-game-nick'),'Test_Player');f.run("go('Реестр')");assert.match(f.text(),/нужен вход/);assert.equal(f.requests.length,1);
f=launch({initData:'TEST',payload:{account:{id:'123',role:'founder'}}});await new Promise(r=>setTimeout(r,0));assert.match(f.text(),/Сервер не выдал сессию/);assert.equal(f.run('verifiedAccount'),null);assert.equal(f.requests.length,1);
console.log('PASS: outside-Telegram UX, local archive preservation, no experimental game call, automatic auth, correct trusted endpoint, no credential persistence, logout, denied session, no retry loop, missing server session');
