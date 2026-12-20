import {sendNotice,validNotice} from './notify.mjs';
import {exportDatabase} from './backup.mjs';
import {getServer} from './connect.mjs';
const enc=new TextEncoder();
async function hmac(key,message){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(message)));}
export async function verify(init,token,now=Math.floor(Date.now()/1000)){
 if(typeof init!=='string'||init.length>16000||!token)throw Error('Invalid credentials');
 const p=new URLSearchParams(init);const entries=[...p];if(new Set(entries.map(([k])=>k)).size!==entries.length)throw Error('Duplicate fields');
 const hash=p.get('hash');if(!/^[a-f0-9]{64}$/.test(hash||''))throw Error('Invalid hash');p.delete('hash');
 const data=[...p].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const secret=await hmac(enc.encode('WebAppData'),token);const expected=await hmac(secret,data);let diff=0;for(let i=0;i<32;i++)diff|=expected[i]^parseInt(hash.slice(i*2,i*2+2),16);if(diff)throw Error('Invalid signature');
 const date=p.get('auth_date');if(!/^\d+$/.test(date||'')||now-Number(date)>300||Number(date)>now+30)throw Error('Expired data');
 const user=JSON.parse(p.get('user')||'null');if(!user||!Number.isSafeInteger(user.id)||user.id<=0)throw Error('Invalid user');return {id:String(user.id),firstName:String(user.first_name||'').slice(0,128)};
}
export async function issueSession(id, secret, now=Math.floor(Date.now()/1000)){
 const payload=id+'.'+(now+3600);const sig=await hmac(enc.encode(secret),payload);return payload+'.'+Array.from(sig,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function readSession(token,secret,now=Math.floor(Date.now()/1000)){
 if(typeof token!=='string'||!secret||!/^\d{1,16}\.\d+\.[a-f0-9]{64}$/.test(token))throw Error('Invalid session');
 const [id,exp,sig]=token.split('.');if(Number(exp)<=now||Number(exp)>now+3600)throw Error('Expired session');const expected=await hmac(enc.encode(secret),id+'.'+exp);let diff=0;for(let i=0;i<32;i++)diff|=expected[i]^parseInt(sig.slice(i*2,i*2+2),16);if(diff)throw Error('Invalid session');return {id};
}
export default {async fetch(req,env){
 const origin=req.headers.get('Origin');const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(!env.APP_ORIGIN||origin!==env.APP_ORIGIN)return reply({error:'Origin denied'},403);
 Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'});
 const path=new URL(req.url).pathname;
 if(!['/auth/telegram','/members/list','/members/change','/management/list','/management/add','/connect/status','/backup/export','/notify/send'].includes(path))return reply({error:'Not found'},404);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply({error:'Method denied'},405);
 if(path==='/connect/status'){if(env.ENABLE_BR_MONITOR!=='true')return reply({error:'Мониторинг не включён владельцем'},503);try{return reply(await getServer());}catch{return reply({error:'Источник недоступен или формат изменился'},502);}}
 if(!env.BOT_TOKEN)return reply({error:'Backend not configured'},503);
 let body,account;try{const raw=await req.text();if(raw.length>20000)return reply({error:'Request too large'},413);body=JSON.parse(raw);account=path==='/auth/telegram'?await verify(body.initData,env.BOT_TOKEN):await readSession(body.session,env.SESSION_SECRET);}catch{return reply({error:'Откройте Mini App заново.'},401);}
 try{
 const roles=JSON.parse(env.ALLOWED_USERS||'{}');const founder=Object.hasOwn(roles,account.id)&&roles[account.id]==='founder';
 if(path==='/auth/telegram'&&!env.DB){const role=Object.hasOwn(roles,account.id)?roles[account.id]:null;if(!['founder','member'].includes(role))return reply({error:'Access denied'},403);return reply({account:{...account,role}});}
 if(!env.DB)return reply({error:'D1 not configured'},503);
 const me=await env.DB.prepare('SELECT * FROM members WHERE telegram_id=? AND active=1').bind(account.id).first();
 if(!founder&&!me)return reply({error:'Access denied'},403);
 const role=founder?'founder':me.role;
 if(path==='/auth/telegram'){if(!env.SESSION_SECRET||env.SESSION_SECRET.length<32)return reply({error:'Session secret not configured'},503);return reply({account:{...account,role},session:await issueSession(account.id,env.SESSION_SECRET)});}
 if(path==='/members/list'){const result=await env.DB.prepare('SELECT id,nickname,role,active,created_at FROM members ORDER BY id').all();return reply({members:result.results,role});}
 if(path==='/management/list'){
 const result=await env.DB.prepare('SELECT id,category,title,detail,amount,created_at FROM management ORDER BY id DESC LIMIT 200').all();
 const totals=await env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) income, COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) expense FROM management WHERE category='finance'").first();
 return reply({records:result.results,totals,role});}
 if(!founder)return reply({error:'Founder only'},403);
 if(path==='/notify/send'){
 if(env.ENABLE_NOTICES!=='true'||!env.NOTICE_CHAT_ID)return reply({error:'Уведомления не настроены'},503);
 if(!validNotice(body.text))return reply({error:'Введите текст до 1000 символов'},400);
 try{await sendNotice(env.BOT_TOKEN,env.NOTICE_CHAT_ID,body.text);}catch{return reply({error:'Telegram не подтвердил отправку'},502);}
 return reply({ok:true});
 }
 if(path==='/backup/export'){try{return reply(await exportDatabase(env.DB));}catch{return reply({error:'Export failed or exceeds limit'},413);}}
 if(path==='/management/add'){
 const {category,title,detail,amount}=body;
 if(!['finance','fleet','storage','documents','events','awards'].includes(category)||typeof title!=='string'||!title.trim()||title.length>120||typeof detail!=='string'||detail.length>2000||!Number.isSafeInteger(amount)||Math.abs(amount)>1000000000||(category==='finance'?amount===0:amount!==0))return reply({error:'Invalid record'},400);
 await env.DB.batch([env.DB.prepare('INSERT INTO management(category,title,detail,amount,actor) VALUES(?,?,?,?,?)').bind(category,title.trim(),detail,amount,account.id),env.DB.prepare('INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)').bind(account.id,'management:'+category,title.trim())]);return reply({ok:true});}

 const {action,nickname,telegramId,id}=body;
 if(action==='add'){
 if(typeof nickname!=='string'||!/^[A-Za-z0-9_]{3,32}$/.test(nickname)||typeof telegramId!=='string'||!/^\d{1,16}$/.test(telegramId)||telegramId==='0'||Object.hasOwn(roles,telegramId))return reply({error:'Invalid member'},400);
 await env.DB.batch([env.DB.prepare('INSERT INTO members(nickname,telegram_id) VALUES(?,?)').bind(nickname,telegramId),env.DB.prepare('INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)').bind(account.id,'add',nickname)]);
 }else if(action==='remove'||action==='restore'){
 if(!Number.isSafeInteger(id)||id<1)return reply({error:'Invalid ID'},400);
 const target=await env.DB.prepare('SELECT * FROM members WHERE id=?').bind(id).first();if(!target||target.role==='founder'||Object.hasOwn(roles,target.telegram_id))return reply({error:'Protected or missing member'},400);
 await env.DB.batch([env.DB.prepare('UPDATE members SET active=? WHERE id=?').bind(action==='restore'?1:0,id),env.DB.prepare('INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)').bind(account.id,action,String(id))]);
 }else return reply({error:'Invalid action'},400);
 return reply({ok:true});
 }catch{return reply({error:'Database operation failed (check configuration or duplicate records)'},409);}
}};
