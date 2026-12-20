import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const now=Math.floor(Date.now()/1000);
const {publicKey,privateKey}=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const key=Buffer.from(await crypto.subtle.exportKey('raw',publicKey)).toString('hex');
const originalKey='e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const bot='9063781477';
const localSrc=readFileSync(new URL('../telegram-identity.js',import.meta.url),'utf8');
const ctx=vm.createContext({crypto,URLSearchParams,TextEncoder,atob});
vm.runInContext(localSrc,ctx);
const verifyLocal=raw=>ctx.verifyTelegramPublic(raw,{keyHex:key,now});
const server=await import('data:text/javascript;base64,'+Buffer.from(readFileSync(new URL('../server-auth-fix/worker.mjs',import.meta.url),'utf8').replace(originalKey,key)).toString('base64'));
async function signed({id=123,date=now,botId=bot}={}){
 const p=new URLSearchParams({auth_date:String(date),user:JSON.stringify({id,first_name:'Test'})});
 const message=botId+':WebAppData\n'+[...p].sort().map(([k,v])=>k+'='+v).join('\n');
 p.set('signature',Buffer.from(await crypto.subtle.sign('Ed25519',privateKey,new TextEncoder().encode(message))).toString('base64url'));
 p.set('hash','0'.repeat(64));return p.toString();
}
const raw=await signed();
const altered=new URLSearchParams(raw);altered.set('user',JSON.stringify({id:456,first_name:'Fake'}));
const wrongBot=await signed({botId:'10000000'}),old=await signed({date:now-1801}),fresh=await signed({date:now-600});
const noSig=new URLSearchParams(raw);noSig.delete('signature');
const origin='https://theodbor.github.io';
const env={APP_ORIGIN:origin,SESSION_SECRET:'test-only-not-a-real-secret-0123456789',OWNER_TELEGRAM_ID:'123',DB:{prepare(){return {bind(){return {first:async()=>null}}}}}};
async function request(data,overrides={}){return server.default.fetch(new Request('https://test.invalid/auth/telegram',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({initData:data})}),{...env,...overrides})}
test('Public identity: genuine and old signatures are identifiable, but altered, foreign and duplicate claims are not',async()=>{
 assert.equal((await verifyLocal(raw)).identity.id,'123');assert.equal((await verifyLocal(fresh)).fresh,true);
 assert.equal((await verifyLocal(old)).fresh,false);
 for(const x of [altered.toString(),wrongBot,raw+'&user=123',noSig.toString()])assert.equal((await verifyLocal(x)).ok,false);
});
test('Worker accepts Telegram signature without a bot token and preserves founder roles',async()=>{
 for(const r of [await request(raw),await request(fresh,{BOT_TOKEN:'wrong'} )]){assert.equal(r.status,200);const d=await r.json();assert.equal(d.account.role,'founder');assert.equal((await server.readSession(d.session,env.SESSION_SECRET)).id,'123')}
});
test('Worker rejects tampered, unsigned, foreign and duplicate credentials',async()=>{
 for(const x of [altered.toString(),wrongBot,raw+'&auth_date='+now,noSig.toString()]){const r=await request(x);assert.equal(r.status,401);assert.equal((await r.json()).code,'BAD_AUTH')}
 const r=await request(old);assert.equal(r.status,401);assert.equal((await r.json()).code,'EXPIRED_INIT');
});
test('Valid identity does not grant membership; missing session secret is refused',async()=>{
 assert.equal((await request(await signed({id:456}))).status,403);
 assert.equal((await request(raw,{OWNER_TELEGRAM_ID:undefined,ALLOWED_USERS:'{}'})).status,403);
 assert.equal((await request(raw,{SESSION_SECRET:'short'})).status,503);
});
