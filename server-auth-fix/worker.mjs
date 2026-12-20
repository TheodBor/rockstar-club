function validNotice(text){return typeof text==='string'&&text.trim().length>0&&text.length<=1000;}
async function sendNotice(token,chat,text,fetcher=fetch){
 if(!token||!/^\-?\d{1,20}$/.test(chat||'')||!validNotice(text))throw Error('Invalid notification configuration');
 const r=await fetcher(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text:'ROCKSTAR CLUB • '+text.trim()}),signal:AbortSignal.timeout(8000)});
 if(!r.ok||!(await r.json()).ok)throw Error('Telegram rejected notification');
}

async function exportDatabase(db){
 const tables=['members','management','member_log'];
 const results=await db.batch(tables.map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY id LIMIT 10001')));
 if(results.some(r=>r.results.length>10000))throw Error('Export limit');
 return {version:1,createdAt:new Date().toISOString(),tables:Object.fromEntries(tables.map((t,i)=>[t,results[i].results]))};
}

function parseServer(data){
 if(!Array.isArray(data))throw Error('Unknown format');
 const matches=data.filter(x=>x&&[x.name,x.firstname].some(n=>typeof n==='string'&&/^(TOLYATTI|ТОЛЬЯТТИ)$/iu.test(n.trim())));
 if(matches.length!==1)throw Error('Server missing or ambiguous');
 const x=matches[0]; const num=v=>typeof v==='number'||(typeof v==='string'&&/^\d+$/.test(v))?Number(v):NaN;
 const online=num(x.online),capacity=num(x.maxonline);
 if(!Number.isSafeInteger(online)||online<0||online>100000)throw Error('Invalid online');
 return {server:'TOLYATTI',online,capacity:Number.isSafeInteger(capacity)&&capacity>=online&&capacity>0&&capacity<=100000?capacity:null};
}
async function getServer(fetcher=fetch){
 const source='https://api.blackrussia.online/servers.json';
 const r=await fetcher(source,{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Accept:'application/json'}});
 if(!r.ok)throw Error('Upstream unavailable');
 const raw=await r.text();if(raw.length>1000000)throw Error('Response too large');
 return {...parseServer(JSON.parse(raw)),source,fetchedAt:new Date().toISOString(),verifiedSource:false};
}

const enc=new TextEncoder();
async function hmac(key,message){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(message)));}
// Telegram Mini Apps public Ed25519 verification, bound to this bot.
// See https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
// Worker authority: accept only signatures verified with this fixed production bot ID and Telegram key.
const RC_BOT_ID='9063781477';
const RC_TELEGRAM_KEY='e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const RC_AUTH_MAX_AGE=1800;
async function verifyTelegramPublic(raw,{botId=RC_BOT_ID,keyHex=RC_TELEGRAM_KEY,now=Math.floor(Date.now()/1000)}={}){
 const invalid=reason=>({ok:false,reason});
 if(typeof raw!=='string'||!raw||raw.length>16000)return invalid('no-data');
 try{
  const p=new URLSearchParams(raw),pairs=[...p];
  if(new Set(pairs.map(([k])=>k)).size!==pairs.length)return invalid('duplicate');
  const signature=p.get('signature'),time=p.get('auth_date');
  if(!signature)return invalid('no-signature');
  if(!/^[A-Za-z0-9_-]{86}(?:==)?$/.test(signature)||!/^\d{1,12}$/.test(time||'')||!/^\d{1,16}$/.test(botId)||!/^[a-f0-9]{64}$/i.test(keyHex))return invalid('format');
  const unpadded=signature.replace(/=+$/,'').replace(/-/g,'+').replace(/_/g,'/');
  const sig=Uint8Array.from(atob(unpadded+'=='),c=>c.charCodeAt(0));
  const msg=botId+':WebAppData\n'+pairs.filter(([k])=>k!=='hash'&&k!=='signature').sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
  if(sig.length!==64)return invalid('format');
  let key;try{key=await crypto.subtle.importKey('raw',Uint8Array.from(keyHex.match(/../g),h=>parseInt(h,16)),{name:'Ed25519'},false,['verify']);}catch{return invalid('unsupported')}
  if(!await crypto.subtle.verify({name:'Ed25519'},key,sig,new TextEncoder().encode(msg)))return invalid('signature');
  const u=JSON.parse(p.get('user')||'null');
  if(!u||!Number.isSafeInteger(u.id)||u.id<=0)return invalid('user');
  const age=now-Number(time);
  return {ok:true,fresh:age>=-60&&age<=RC_AUTH_MAX_AGE,age,identity:{id:String(u.id),firstName:String(u.first_name||'').slice(0,128),lastName:String(u.last_name||'').slice(0,128),username:String(u.username||'').slice(0,64)}};
 }catch{return invalid('format')}
}

export async function verify(init,token,now=Math.floor(Date.now()/1000),allowLegacy=false){
 if(typeof init!=='string'||!init||init.length>16000)throw Error('BAD_AUTH');
 const p=new URLSearchParams(init),entries=[...p];
 if(new Set(entries.map(([k])=>k)).size!==entries.length)throw Error('BAD_AUTH');
 const date=p.get('auth_date');
 if(!/^\d{1,12}$/.test(date||''))throw Error('BAD_AUTH');
 if(now-Number(date)>RC_AUTH_MAX_AGE||Number(date)>now+60)throw Error('EXPIRED_INIT');
 if(p.has('signature')){
  const result=await verifyTelegramPublic(init,{now});
  if(!result.ok)throw Error('BAD_AUTH');
  if(!result.fresh)throw Error('EXPIRED_INIT');
  return result.identity;
 }
 // Deliberate opt-in only after rotating any exposed bot token.
 if(!allowLegacy||typeof token!=='string'||!token.startsWith(RC_BOT_ID+':'))throw Error('BAD_AUTH');
 const hash=p.get('hash');if(!/^[a-f0-9]{64}$/.test(hash||''))throw Error('BAD_AUTH');p.delete('hash');
 const data=[...p].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const secret=await hmac(enc.encode('WebAppData'),token);const expected=await hmac(secret,data);let diff=0;for(let i=0;i<32;i++)diff|=expected[i]^parseInt(hash.slice(i*2,i*2+2),16);if(diff)throw Error('BAD_AUTH');
 const user=JSON.parse(p.get('user')||'null');if(!user||!Number.isSafeInteger(user.id)||user.id<=0)throw Error('BAD_AUTH');return {id:String(user.id),firstName:String(user.first_name||'').slice(0,128),lastName:String(user.last_name||'').slice(0,128),username:String(user.username||'').slice(0,64)};
}
export async function issueSession(id, secret, now=Math.floor(Date.now()/1000)){
 const payload=id+'.'+(now+3600);const sig=await hmac(enc.encode(secret),payload);return payload+'.'+Array.from(sig,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function readSession(token,secret,now=Math.floor(Date.now()/1000)){
 if(typeof token!=='string'||!secret||!/^\d{1,16}\.\d+\.[a-f0-9]{64}$/.test(token))throw Error('Invalid session');
 const [id,exp,sig]=token.split('.');if(Number(exp)<=now||Number(exp)>now+3600)throw Error('Expired session');const expected=await hmac(enc.encode(secret),id+'.'+exp);let diff=0;for(let i=0;i<32;i++)diff|=expected[i]^parseInt(sig.slice(i*2,i*2+2),16);if(diff)throw Error('Invalid session');return {id};
}
export default {async fetch(req,env){
 const db=env.DB || env.D8;
 const origin=req.headers.get('Origin');const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(!env.APP_ORIGIN||origin!==env.APP_ORIGIN)return reply({error:'Origin denied'},403);
 Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'});
 const path=new URL(req.url).pathname;
 if(!['/auth/telegram','/members/list','/members/change','/management/list','/management/add','/connect/status','/backup/export','/notify/send'].includes(path))return reply({error:'Not found'},404);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply({error:'Method denied'},405);
 if(path==='/connect/status'){if(env.ENABLE_BR_MONITOR!=='true')return reply({error:'Мониторинг не включён владельцем'},503);try{return reply(await getServer());}catch{return reply({error:'Источник недоступен или формат изменился'},502);}}
 if(typeof env.SESSION_SECRET!=='string'||env.SESSION_SECRET.length<32)return reply({error:'Session secret not configured'},503);
 let body,account;try{const raw=await req.text();if(raw.length>20000)return reply({error:'Request too large'},413);body=JSON.parse(raw);account=path==='/auth/telegram'?await verify(body.initData,env.BOT_TOKEN,Math.floor(Date.now()/1000),env.ALLOW_LEGACY_HMAC==='true'):await readSession(body.session,env.SESSION_SECRET);}catch(e){const code=e?.message==='EXPIRED_INIT'?'EXPIRED_INIT':'BAD_AUTH';return reply({error:code==='EXPIRED_INIT'?'Данные Telegram устарели.':'Подпись Telegram не подтверждена.',code},401);}
 try{
 const roles=JSON.parse(env.ALLOWED_USERS||'{}');
 const owner=env.OWNER_TELEGRAM_ID;
 const isFounder=id=>((typeof owner==='string'&&/^[1-9]\d{0,15}$/.test(owner)&&id===owner)||(Object.hasOwn(roles,id)&&roles[id]==='founder'));
 const founder=isFounder(account.id);
 
 if(!db)return reply({error:'D1 not configured'},503);
 const me=await db.prepare('SELECT * FROM members WHERE telegram_id=? AND active=1').bind(account.id).first();
 if(!founder&&!me)return reply({error:'Access denied'},403);
 const role=founder?'founder':me.role;
 if(path==='/auth/telegram'){if(!env.SESSION_SECRET||env.SESSION_SECRET.length<32)return reply({error:'Session secret not configured'},503);return reply({account:{...account,role},session:await issueSession(account.id,env.SESSION_SECRET)});}
 if(path==='/members/list'){const result=await db.prepare('SELECT id,nickname,role,active,created_at FROM members ORDER BY id').all();return reply({members:result.results,role});}
 if(path==='/management/list'){
 const result=await db.prepare('SELECT id,category,title,detail,amount,created_at FROM management ORDER BY id DESC LIMIT 200').all();
 const totals=await db.prepare("SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) income, COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) expense FROM management WHERE category='finance'").first();
 return reply({records:result.results,totals,role});}
 if(!founder)return reply({error:'Founder only'},403);
 if(path==='/notify/send'){
 if(env.ENABLE_NOTICES!=='true'||!env.NOTICE_CHAT_ID||typeof env.BOT_TOKEN!=='string'||!env.BOT_TOKEN.startsWith(RC_BOT_ID+':'))return reply({error:'Уведомления не настроены'},503);
 if(!validNotice(body.text))return reply({error:'Введите текст до 1000 символов'},400);
 try{await sendNotice(env.BOT_TOKEN,env.NOTICE_CHAT_ID,body.text);}catch{return reply({error:'Telegram не подтвердил отправку'},502);}
 return reply({ok:true});
 }
 if(path==='/backup/export'){try{return reply(await exportDatabase(db));}catch{return reply({error:'Export failed or exceeds limit'},413);}}
 if(path==='/management/add'){
 const {category,title,detail,amount}=body;
 if(!['finance','fleet','storage','documents','events','awards'].includes(category)||typeof title!=='string'||!title.trim()||title.length>120||typeof detail!=='string'||detail.length>2000||!Number.isSafeInteger(amount)||Math.abs(amount)>1000000000||(category==='finance'?amount===0:amount!==0))return reply({error:'Invalid record'},400);
 await db.batch([db.prepare('INSERT INTO management(category,title,detail,amount,actor) VALUES(?,?,?,?,?)').bind(category,title.trim(),detail,amount,account.id),db.prepare('INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)').bind(account.id,'management:'+category,title.trim())]);return reply({ok:true});}

 const {action,nickname,telegramId,id}=body;
 if(action==='add'){
 if(typeof nickname!=='string'||!/^[A-Za-z0-9_]{3,32}$/.test(nickname)||typeof telegramId!=='string'||!/^\d{1,16}$/.test(telegramId)||telegramId==='0'||(Object.hasOwn(roles,telegramId)||isFounder(telegramId)))return reply({error:'Invalid member'},400);
 await db.batch([db.prepare('INSERT INTO members(nickname,telegram_id) VALUES(?,?)').bind(nickname,telegramId),db.prepare('INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)').bind(account.id,'add',nickname)]);
 }else if(action==='remove'||action==='restore'){
 if(!Number.isSafeInteger(id)||id<1)return reply({error:'Invalid ID'},400);
 const target=await db.prepare('SELECT * FROM members WHERE id=?').bind(id).first();if(!target||target.role==='founder'||(Object.hasOwn(roles,target.telegram_id)||isFounder(target.telegram_id)))return reply({error:'Protected or missing member'},400);
 await db.batch([db.prepare('UPDATE members SET active=? WHERE id=?').bind(action==='restore'?1:0,id),db.prepare('INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)').bind(account.id,action,String(id))]);
 }else return reply({error:'Invalid action'},400);
 return reply({ok:true});
 }catch{return reply({error:'Database operation failed (check configuration or duplicate records)'},409);}
}};
