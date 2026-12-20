// ROCKSTAR CLUB 4.0-beta.1 · same-origin API, no client-authorized roles.
const VERSION='4.0-beta.1';
const enc=new TextEncoder();
const errors={
 NO_STORAGE:'Галерея заполнена. Свяжись с руководителем семьи.',
 MEET_UNAVAILABLE:'Запись закрыта или все места уже заняты. Обнови данные.',
 NO_INIT:'Откройте приложение кнопкой меню в Telegram.',
 BAD_AUTH:'Telegram не подтвердил вход. Если ошибка повторяется, обратитесь к руководителю.',
 EXPIRED_INIT:'Срок входа истёк. Закройте Mini App и снова откройте его кнопкой бота.',
 SESSION_EXPIRED:'Сессия истекла. Войдите снова через Telegram.',
 CONFIG:'Сервис ещё не настроен. Обратитесь к руководителю.',
 DB_UNAVAILABLE:'Сервис данных временно недоступен. Попробуйте позже.',
 DENIED:'Это действие недоступно для вашей роли.',
 INVALID:'Проверьте заполненные поля.',
 CONFLICT:'Запись уже существует или была изменена. Обновите страницу.',
 BAD_REQUEST:'Не удалось обработать запрос.',
 ORIGIN:'Запрос отклонён.',
 NOT_FOUND:'Раздел не найден.',
 METHOD:'Метод не поддерживается.'
};
class AppError extends Error{constructor(code,status=400){super(errors[code]||code);this.code=code;this.status=status;}}
const fail=(code,status)=>{throw new AppError(code,status)};
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
async function sign(key,message){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,enc.encode(message)));}
function equalsHex(bytes,value){if(!/^[a-f0-9]{64}$/.test(value||''))return false;let diff=0;for(let i=0;i<32;i++)diff|=bytes[i]^parseInt(value.slice(i*2,i*2+2),16);return diff===0;}
const nowSeconds=()=>Math.floor(Date.now()/1000);
const validId=s=>typeof s==='string'&&/^[1-9]\d{0,15}$/.test(s);
export async function verifyTelegram(init,token,now=nowSeconds()){
 if(typeof init!=='string'||!init)fail('NO_INIT',401);
 if(init.length>16000)fail('BAD_AUTH',401);
 const params=new URLSearchParams(init);const pairs=[...params];
 if(new Set(pairs.map(([k])=>k)).size!==pairs.length)fail('BAD_AUTH',401);
 const hash=params.get('hash');params.delete('hash');
 const data=[...params].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const secret=await sign(enc.encode('WebAppData'),token);
 if(!equalsHex(await sign(secret,data),hash))fail('BAD_AUTH',401);
 const date=params.get('auth_date');
 if(!/^\d{1,12}$/.test(date||'')||Number(date)>now+60||now-Number(date)>1800)fail('EXPIRED_INIT',401);
 let u;try{u=JSON.parse(params.get('user')||'null')}catch{fail('BAD_AUTH',401)}
 if(!u||!Number.isSafeInteger(u.id)||!validId(String(u.id)))fail('BAD_AUTH',401);
 return {id:String(u.id),name:[u.first_name,u.last_name].filter(x=>typeof x==='string'&&x.trim()).join(' ').slice(0,100)||'Участник Telegram'};
}
export async function issueSession(account,secret,now=nowSeconds()){
 const data={id:account.id,name:account.name,exp:now+3600,nonce:crypto.randomUUID()};
 const payload=hex(enc.encode(JSON.stringify(data)));
 return payload+'.'+hex(await sign(enc.encode(secret),payload));
}
export async function readSession(token,secret,now=nowSeconds()){
 if(typeof token!=='string'||token.length>1800||!/^([a-f0-9]+)\.[a-f0-9]{64}$/.test(token))fail('SESSION_EXPIRED',401);
 const [payload,sig]=token.split('.');
 if(payload.length%2||!equalsHex(await sign(enc.encode(secret),payload),sig))fail('SESSION_EXPIRED',401);
 let data;try{const bytes=Uint8Array.from(payload.match(/../g),h=>parseInt(h,16));data=JSON.parse(new TextDecoder().decode(bytes));}catch{fail('SESSION_EXPIRED',401)}
 if(!validId(data?.id)||typeof data.name!=='string'||data.name.length>100||!Number.isSafeInteger(data.exp)||data.exp<=now||data.exp>now+3660)fail('SESSION_EXPIRED',401);
 return {id:data.id,name:data.name};
}
function config(env){
 const db=env.DB||env.D8;
 if(!db||typeof env.BOT_TOKEN!=='string'||!/^\d+:[A-Za-z0-9_-]{20,}$/.test(env.BOT_TOKEN)||typeof env.SESSION_SECRET!=='string'||env.SESSION_SECRET.length<32)fail('CONFIG',503);
 let founders;try{founders=JSON.parse(env.ALLOWED_USERS||'{}');if(!founders||typeof founders!=='object'||Array.isArray(founders))throw Error();}catch{fail('CONFIG',503)}
 if(env.OWNER_TELEGRAM_ID&&!validId(env.OWNER_TELEGRAM_ID))fail('CONFIG',503);
 if(!env.OWNER_TELEGRAM_ID&&!Object.entries(founders).some(([id,role])=>validId(id)&&role==='founder'))fail('CONFIG',503);
 return {db,founders,owner:env.OWNER_TELEGRAM_ID||'',secret:env.SESSION_SECRET,token:env.BOT_TOKEN};
}
const stmt=(db,sql,...params)=>params.length?db.prepare(sql).bind(...params):db.prepare(sql);
const first=(db,sql,...params)=>stmt(db,sql,...params).first();
const rows=async(db,sql,...params)=>(await stmt(db,sql,...params).all()).results||[];
const founderOnly=a=>{if(a.role!=='founder')fail('DENIED',403)};
const PERMISSIONS=['recruit','events','awards','gallery','finance','assets','docs'];
const allowed=(a,p)=>a.role==='founder'||(a.role==='member'&&a.permissions.includes(p));
const permit=(a,p)=>{if(!allowed(a,p))fail('DENIED',403)};
const memberOnly=a=>{if(!['founder','member'].includes(a.role))fail('DENIED',403)};
const clean=(s,max)=>typeof s==='string'&&s.trim().length<=max?s.trim():null;
const validNick=s=>typeof s==='string'&&/^[A-Za-z0-9]{2,20}_[A-Za-z0-9]{2,20}$/.test(s);
const validRecordId=id=>Number.isSafeInteger(id)&&id>0;
const validPollId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
const categories=['finance','events','awards','fleet','storage','documents'];
async function getAccount(conf,identity){
 const m=await first(conf.db,'SELECT m.id,m.nickname,m.role,m.active,m.created_at,r.name AS rankName FROM members m LEFT JOIN rc4_member_ranks mr ON mr.member_id=m.id LEFT JOIN rc4_ranks r ON r.id=mr.rank_id WHERE m.telegram_id=?',identity.id);
 const isFounder=identity.id===conf.owner||(Object.hasOwn(conf.founders,identity.id)&&conf.founders[identity.id]==='founder');
 const prefs=await first(conf.db,'SELECT enabled FROM rc4_alerts WHERE telegram_id=?',identity.id);
 const privileges=m&&m.active===1?await first(conf.db,'SELECT permissions FROM rc4_staff WHERE member_id=?',m.id):null;
 const profile=m?await first(conf.db,'SELECT bio,duty FROM rc4_profiles WHERE member_id=?',m.id):null;
 const theme=await first(conf.db,'SELECT theme FROM rc4_theme WHERE telegram_id=?',identity.id);
 return {...identity,permissions:isFounder?PERMISSIONS:(privileges?.permissions||'').split(',').filter(p=>PERMISSIONS.includes(p)),bio:profile?.bio||'',duty:profile?.duty||'',theme:theme?.theme||null,alerts:prefs?.enabled===1,role:isFounder?'founder':m?.active===1?'member':'guest',nickname:m?.nickname||null,memberId:m?.id||null,joinedAt:m?.created_at||null,rankName:m?.rankName||null,inactive:m?.active===0&&!isFounder};
}
async function bootstrap(db,account){
 const inbox=await rows(db,'SELECT id,message,seen,created_at FROM rc4_notices WHERE recipient=? ORDER BY id DESC LIMIT 100',account.id);
 if(account.role==='guest')return {account,inbox,application:await first(db,'SELECT id,nickname,status,created_at,decided_at FROM rc4_applications WHERE telegram_id=?',account.id)};
 memberOnly(account);
 const isFounder=account.role==='founder';
 const members=await rows(db,"SELECT m.id,m.nickname,m.role,m.active,m.created_at,r.name AS rankName,r.id AS rankId,COALESCE(p.bio,'') AS bio,COALESCE(p.duty,'') AS duty FROM members m LEFT JOIN rc4_profiles p ON p.member_id=m.id LEFT JOIN rc4_member_ranks mr ON mr.member_id=m.id LEFT JOIN rc4_ranks r ON r.id=mr.rank_id WHERE m.active=1 ORDER BY COALESCE(r.position,1001),m.nickname COLLATE NOCASE LIMIT 1000");
 const count=await first(db,'SELECT COUNT(*) AS n FROM members WHERE active=1');
 const records=await rows(db,`SELECT m.id,m.category,m.title,m.detail,m.amount,m.created_at,f.kind,f.member_id AS memberId,f.reversal_of AS reversalOf,r.reversal_id AS reversedBy FROM management m LEFT JOIN rc4_finance_meta f ON f.record_id=m.id LEFT JOIN rc4_reversals r ON r.record_id=m.id WHERE category IN ('events','awards') OR (category='finance' AND ?=1) OR (category IN ('fleet','storage') AND ?=1) OR (category='documents' AND ?=1) ORDER BY m.id DESC LIMIT 200`,allowed(account,'finance')?1:0,allowed(account,'assets')?1:0,allowed(account,'docs')?1:0);
 const ranks=await rows(db,'SELECT id,name,position FROM rc4_ranks ORDER BY position,id');
 const pollRows=await rows(db,`SELECT p.id,p.question,p.detail,p.status,p.created_at,p.closed_at,o.id AS optionId,o.label,o.position,COUNT(v.id) AS votes,MAX(CASE WHEN v.telegram_id=? THEN 1 ELSE 0 END) AS chosen
 FROM rc4_polls p JOIN rc4_poll_options o ON o.poll_id=p.id LEFT JOIN rc4_poll_votes v ON v.option_id=o.id
 WHERE p.id IN (SELECT id FROM rc4_polls ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END,created_at DESC,id DESC LIMIT 40)
 GROUP BY p.id,o.id ORDER BY CASE p.status WHEN 'open' THEN 0 ELSE 1 END,p.created_at DESC,p.id,o.position`,account.id);
 const pollsMap=new Map();
 for(const r of pollRows){
  if(!pollsMap.has(r.id))pollsMap.set(r.id,{id:r.id,question:r.question,detail:r.detail,status:r.status,created_at:r.created_at,closed_at:r.closed_at,options:[],myOptionId:null,total:0});
  const p=pollsMap.get(r.id);p.options.push({id:r.optionId,label:r.label,votes:r.votes});p.total+=r.votes;if(r.chosen)p.myOptionId=r.optionId;
 }
 const data={account,inbox,members,memberCount:count.n,records,ranks,polls:[...pollsMap.values()]};
 data.documents=await rows(db,"SELECT id,title,content,visibility,archived,revision,updated_at FROM rc4_documents WHERE (visibility='club' AND archived=0) OR ?=1 ORDER BY updated_at DESC,id DESC LIMIT 100",allowed(account,'docs')?1:0);
 if(allowed(account,'assets')){
  data.assets=await rows(db,"SELECT a.*,m.nickname AS keeper FROM rc4_assets a LEFT JOIN members m ON m.id=a.custodian ORDER BY status='archived',a.kind,a.name LIMIT 500");
  data.moves=await rows(db,'SELECT a.name,m.id,m.asset_id,m.delta,m.reason,m.created_at FROM rc4_asset_moves m JOIN rc4_assets a ON a.id=m.asset_id ORDER BY m.id DESC LIMIT 100');
 }
 if(isFounder)data.staff=await rows(db,'SELECT member_id AS memberId,permissions FROM rc4_staff');
 if(allowed(account,'finance')){
  data.finance=await first(db,"SELECT COALESCE(SUM(CASE WHEN amount>0 THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN amount<0 THEN -amount ELSE 0 END),0) expense FROM management WHERE category='finance'");
  data.financeMonths=await rows(db,"SELECT strftime('%Y-%m',created_at,'+4 hours') AS month,SUM(CASE WHEN amount>0 THEN amount ELSE 0 END) AS income,-SUM(CASE WHEN amount<0 THEN amount ELSE 0 END) AS expense FROM management WHERE category='finance' GROUP BY month ORDER BY month DESC LIMIT 24");
 }
 const now=Date.now();
 data.meets=await rows(db,`SELECT e.id,e.title,e.description,e.place,e.start_at AS start,e.capacity,e.cancelled,e.change_token AS changeToken,
 COUNT(s.id) AS going,COALESCE(MAX(s.telegram_id=?),0) AS joined
 FROM rc4_meets e LEFT JOIN rc4_signups s ON s.meet_id=e.id GROUP BY e.id
 ORDER BY (e.start_at>? AND e.cancelled=0) DESC,CASE WHEN e.start_at>? AND e.cancelled=0 THEN e.start_at ELSE -e.start_at END LIMIT 60`,account.id,now,now);
 data.honors=await rows(db,'SELECT h.id,h.member_id AS memberId,h.title,h.reason,h.created_at,m.nickname FROM rc4_honors h JOIN members m ON m.id=h.member_id WHERE m.active=1 ORDER BY h.id DESC LIMIT 100');
 data.photos=await rows(db,'SELECT id,caption,author,created_at,hidden FROM rc4_photos WHERE hidden=0 OR ?=1 ORDER BY created_at DESC,id LIMIT 80',allowed(account,'gallery')?1:0);
 if(isFounder)data.suspended=await rows(db,'SELECT id,nickname FROM members WHERE active=0 ORDER BY nickname LIMIT 1000');
 if(allowed(account,'recruit')){
  data.applications=await rows(db,"SELECT id,nickname,note,status,created_at FROM rc4_applications WHERE status='pending' ORDER BY id LIMIT 200");
  const pending=await first(db,"SELECT COUNT(*) AS n FROM rc4_applications WHERE status='pending'");
  data.pendingCount=pending.n;
 }
 if(isFounder){
  data.audit=await rows(db,"SELECT l.id,l.action,l.detail,l.created_at,COALESCE(m.nickname,CASE WHEN l.actor=? THEN 'Основатель' ELSE 'Telegram '+l.actor END) AS actorName FROM member_log l LEFT JOIN members m ON m.telegram_id=l.actor ORDER BY l.id DESC LIMIT 100",account.id);
 }
 return data;
}
async function readBody(req,limit=20000){
 if(!(req.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))fail('BAD_REQUEST',415);
 // Cap before parsing, including chunked requests.
 const reader=req.body?.getReader();if(!reader)fail('BAD_REQUEST');
 const decoder=new TextDecoder();let raw='',size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();fail('BAD_REQUEST',413)}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
 let body;try{body=JSON.parse(raw)}catch{fail('BAD_REQUEST')}
 if(!body||typeof body!=='object'||Array.isArray(body))fail('BAD_REQUEST');return body;
}
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
// Only named account events. Consent is read just before delivery.
async function sendNotice(db,token,telegramId,text,transport){
 try{
  if(!validId(telegramId)||!(await first(db,'SELECT enabled FROM rc4_alerts WHERE telegram_id=? AND enabled=1',telegramId)))return;
  const r=await transport('https://api.telegram.org/bot'+token+'/sendMessage',{
   method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(4500),
   body:JSON.stringify({chat_id:telegramId,text:'ROCKSTAR CLUB · '+text})
  });
  if(r.status===403)await stmt(db,'UPDATE rc4_alerts SET enabled=0 WHERE telegram_id=?',telegramId).run();
  if(!r.ok)console.warn('Telegram notification was not delivered');
 }catch{console.warn('Telegram notification unavailable')}
}
export async function api(req,env,ctx,transport=fetch){
 const url=new URL(req.url),path=url.pathname,origin=req.headers.get('Origin');
 try{
  if(origin&&origin!==url.origin)fail('ORIGIN',403);
  if(path==='/api/health'){
   if(req.method!=='GET')fail('METHOD',405);
   const c=config(env);
   await first(c.db,'SELECT id FROM rc4_applications LIMIT 1');
   await first(c.db,'SELECT id FROM members LIMIT 1');
   await first(c.db,'SELECT id FROM management LIMIT 1');
   await first(c.db,'SELECT id FROM member_log LIMIT 1');
   for(const table of ['rc4_ranks','rc4_member_ranks','rc4_polls','rc4_poll_options','rc4_poll_votes','rc4_meets','rc4_signups','rc4_honors','rc4_photos'])await first(c.db,'SELECT id FROM '+table+' LIMIT 1');
   await first(c.db,'SELECT telegram_id FROM rc4_alerts LIMIT 1');
   await first(c.db,'SELECT id FROM rc4_photo_data LIMIT 1');
   for(const t of ['rc4_staff','rc4_profiles','rc4_assets','rc4_asset_moves','rc4_finance_meta','rc4_reversals','rc4_documents','rc4_notices','rc4_theme'])await first(c.db,'SELECT 1 FROM '+t+' LIMIT 1');
   return reply({ok:true,version:VERSION});
  }
  if(req.method!=='POST')fail('METHOD',405);
  const c=config(env),db=c.db,body=await readBody(req,path==='/api/photo/upload'?1020000:20000);
  if(path==='/api/auth'){
   const identity=await verifyTelegram(body.initData,c.token);
   const account=await getAccount(c,identity);
   const session=await issueSession(identity,c.secret);
   return reply({session,...await bootstrap(db,account)});
  }
  const authorization=req.headers.get('Authorization')||'';
  if(!authorization.startsWith('Bearer '))fail('SESSION_EXPIRED',401);
  const identity=await readSession(authorization.slice(7),c.secret),account=await getAccount(c,identity);
  const logAction=(action,detail)=>stmt(db,'INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)',account.id,action,detail);
  const reload=async()=>reply(await bootstrap(db,await getAccount(c,identity)));
  const notice=async(id,text)=>{
   const task=sendNotice(db,c.token,id,text,transport);
   if(ctx?.waitUntil)ctx.waitUntil(task);else await task;
  };
  if(path==='/api/alerts'){
   if(typeof body.enabled!=='boolean')fail('INVALID');
   await stmt(db,'INSERT INTO rc4_alerts(telegram_id,enabled) VALUES(?,?) ON CONFLICT(telegram_id) DO UPDATE SET enabled=excluded.enabled,updated_at=CURRENT_TIMESTAMP',account.id,body.enabled?1:0).run();
   return reply(await bootstrap(db,await getAccount(c,identity)));
  }
  if(path==='/api/announce'){
   permit(account,'events');
   const message=clean(body.message,500);if(!message)fail('INVALID');
   await db.batch([stmt(db,'INSERT INTO rc4_notices(recipient,message) SELECT telegram_id,? FROM members WHERE active=1',message),logAction('announce',message.slice(0,100))]);
   return reload();
  }
  if(path==='/api/meet/create'){
   permit(account,'events');
   const title=clean(body.title,80),place=clean(body.place,100),description=clean(body.description??'',700);
   const {start,capacity}=body;
   if(!title||!place||description===null||!Number.isSafeInteger(start)||start<=Date.now()||start>Date.now()+366*86400000||!Number.isInteger(capacity)||capacity<1||capacity>1000)fail('INVALID');
   await db.batch([stmt(db,'INSERT INTO rc4_meets(id,title,place,description,start_at,capacity,actor) VALUES(?,?,?,?,?,?,?)',crypto.randomUUID(),title,place,description,start,capacity,account.id),logAction('meet:create',title)]);
   return reload();
  }
  if(path.startsWith('/api/meet/')){
   memberOnly(account);
   const id=body.id;if(!validPollId(id))fail('INVALID');
   const now=Date.now();
   if(path==='/api/meet/edit'){
    permit(account,'events');
    const title=clean(body.title,80),place=clean(body.place,100),description=clean(body.description??'',700);
    const {start,capacity}=body,old=body.changeToken??null;
    if(!title||!place||description===null||!Number.isSafeInteger(start)||start<=now||start>now+366*86400000||!Number.isInteger(capacity)||capacity<1||capacity>1000||old!==null&&!validPollId(old))fail('INVALID');
    const token=crypto.randomUUID();
    const out=await db.batch([
     stmt(db,'UPDATE rc4_meets SET title=?,place=?,description=?,start_at=?,capacity=?,change_token=? WHERE id=? AND cancelled=0 AND start_at>? AND change_token IS ? AND (SELECT COUNT(*) FROM rc4_signups WHERE meet_id=?)<=?',title,place,description,start,capacity,token,id,now,old,id,capacity),
     stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'meet:edit',title FROM rc4_meets WHERE id=? AND change_token=?",account.id,id,token),
     stmt(db,"INSERT INTO rc4_notices(recipient,message) SELECT s.telegram_id,'Изменены условия сбора: '||e.title FROM rc4_signups s JOIN rc4_meets e ON e.id=s.meet_id WHERE e.id=? AND e.change_token=?",id,token)
    ]);
    if(!out[0].meta.changes)fail('CONFLICT',409);
   }else if(path==='/api/meet/cancel'){
    permit(account,'events');
    const change=crypto.randomUUID();
    const out=await db.batch([stmt(db,'UPDATE rc4_meets SET cancelled=1,change_token=? WHERE id=? AND cancelled=0 AND start_at>?',change,id,now),
     stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'meet:cancel',title FROM rc4_meets WHERE id=? AND change_token=?",account.id,id,change),
     stmt(db,"INSERT INTO rc4_notices(recipient,message) SELECT s.telegram_id,'Сбор отменён: '||e.title FROM rc4_signups s JOIN rc4_meets e ON e.id=s.meet_id WHERE e.id=? AND e.change_token=?",id,change)]);
    if(out[0].meta.changes!==1)fail('CONFLICT',409);
   }else if(path==='/api/meet/join'){
    const result=await stmt(db,`INSERT OR IGNORE INTO rc4_signups(meet_id,telegram_id,attendee)
    SELECT e.id,?,? FROM rc4_meets e WHERE e.id=? AND e.cancelled=0 AND e.start_at>? AND
    (SELECT COUNT(*) FROM rc4_signups WHERE meet_id=e.id)<e.capacity AND
    (?=1 OR EXISTS(SELECT 1 FROM members WHERE telegram_id=? AND active=1))`,
     account.id,account.nickname||'Основатель',id,now,account.role==='founder'?1:0,account.id).run();
    if(result.meta.changes!==1)fail('MEET_UNAVAILABLE',409);
   }else if(path==='/api/meet/leave'){
    const result=await stmt(db,'DELETE FROM rc4_signups WHERE meet_id=? AND telegram_id=? AND EXISTS(SELECT 1 FROM rc4_meets WHERE id=? AND cancelled=0 AND start_at>?)',id,account.id,id,now).run();
    if(result.meta.changes!==1)fail('CONFLICT',409);
   }else if(path==='/api/meet/attendees'){
    return reply({attendees:await rows(db,'SELECT attendee FROM rc4_signups WHERE meet_id=? ORDER BY id',id)});
   }else fail('NOT_FOUND',404);
   return reload();
  }
  if(path==='/api/member/access'){
   founderOnly(account);
   if(!validRecordId(body.memberId)||typeof body.active!=='boolean')fail('INVALID');
   const m=await first(db,'SELECT id,nickname,telegram_id,role,active FROM members WHERE id=?',body.memberId);
   if(!m)fail('NOT_FOUND',404);
   if(m.telegram_id===account.id||m.role==='founder'||m.telegram_id===c.owner||Object.hasOwn(c.founders,m.telegram_id))fail('DENIED',403);
   const active=body.active?1:0;
   if(active===m.active)fail('CONFLICT',409);
   const result=await db.batch([
    stmt(db,'UPDATE members SET active=? WHERE id=? AND active=?',active,m.id,m.active),
    stmt(db,'INSERT INTO member_log(actor,action,detail) SELECT ?,?,? WHERE changes()=1',account.id,active?'restore':'remove',m.nickname),
    ...(!active?[stmt(db,'DELETE FROM rc4_staff WHERE member_id=?',m.id),stmt(db,"UPDATE rc4_assets SET custodian=NULL,status=CASE WHEN status='assigned' THEN 'available' ELSE status END,revision=revision+1 WHERE custodian=?",m.id),stmt(db,'DELETE FROM rc4_signups WHERE telegram_id=? AND meet_id IN (SELECT id FROM rc4_meets WHERE start_at>?)',m.telegram_id,Date.now())]:[])
   ]);
   if(!result[0].meta.changes)fail('CONFLICT',409);
   return reload();
  }
  if(path==='/api/honor'){
   permit(account,'awards');
   const title=clean(body.title,80),reason=clean(body.reason??'',250);
   if(!title||reason===null||!validRecordId(body.memberId))fail('INVALID');
   const m=await first(db,'SELECT nickname,telegram_id FROM members WHERE id=? AND active=1',body.memberId);
   if(!m)fail('NOT_FOUND',404);
   await db.batch([stmt(db,'INSERT INTO rc4_honors(member_id,title,reason,actor) VALUES(?,?,?,?)',body.memberId,title,reason,account.id),logAction('honor',m.nickname+' · '+title),stmt(db,'INSERT INTO rc4_notices(recipient,message) VALUES(?,?)',m.telegram_id,'У тебя новая награда. Загляни в профиль в приложении клуба.')]);
   await notice(m.telegram_id,'У тебя новая награда. Загляни в профиль в приложении клуба.');
   return reload();
  }
  if(path==='/api/photo/upload'){
   memberOnly(account);
   const caption=clean(body.caption??'',120);
   if(caption===null||typeof body.jpeg!=='string'||body.jpeg.length>1000000||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(body.jpeg))fail('INVALID');
   let bytes;try{bytes=Uint8Array.from(atob(body.jpeg),ch=>ch.charCodeAt(0))}catch{fail('INVALID')}
   if(bytes.length<100||bytes.at(-2)!==255||bytes.at(-1)!==217)fail('INVALID');
   const id=crypto.randomUUID(),object='club/'+id+'.jpg';
   if(env.BUCKET){
    await env.BUCKET.put(object,bytes,{httpMetadata:{contentType:'image/jpeg'}});
    try{
     await db.batch([stmt(db,'INSERT INTO rc4_photos(id,caption,actor,author) VALUES(?,?,?,?)',id,caption,account.id,account.nickname||'Основатель'),logAction('photo:add',caption||'Фото клуба')]);
    }catch(e){await env.BUCKET.delete(object);throw e}
   }else{
    // Bounded pilot store, all three writes in a single transaction.
    const out=await db.batch([
     stmt(db,'INSERT INTO rc4_photos(id,caption,actor,author) SELECT ?,?,?,? WHERE (SELECT COALESCE(SUM(length(jpeg)),0) FROM rc4_photo_data)+?<=?',id,caption,account.id,account.nickname||'Основатель',bytes.length,32*1024*1024),
     stmt(db,'INSERT INTO rc4_photo_data(id,jpeg) SELECT id,? FROM rc4_photos WHERE id=?',bytes,id),
     stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'photo:add',? FROM rc4_photos WHERE id=?",account.id,caption||'Фото клуба',id)
    ]);
    if(!out[0].meta.changes)fail('NO_STORAGE',507);
   }
   return reload();
  }
  if(path==='/api/photo/read'||path==='/api/photo/visibility'){
   memberOnly(account);
   if(!validPollId(body.id))fail('INVALID');
   const item=await first(db,'SELECT * FROM rc4_photos WHERE id=?',body.id);
   if(!item)fail('NOT_FOUND',404);
   if(path.endsWith('/read')){
    if(item.hidden&&!allowed(account,'gallery'))fail('DENIED',403);
    const local=await first(db,'SELECT jpeg FROM rc4_photo_data WHERE id=?',body.id);
    const obj=local?{body:new Uint8Array(local.jpeg)}:await env.BUCKET?.get('club/'+body.id+'.jpg');if(!obj)fail('NOT_FOUND',404);
    return new Response(obj.body,{headers:{...headers,'Content-Type':'image/jpeg','Content-Security-Policy':"default-src 'none'"}});
   }
   permit(account,'gallery');
   if(typeof body.hidden!=='boolean')fail('INVALID');
   await db.batch([stmt(db,'UPDATE rc4_photos SET hidden=? WHERE id=?',body.hidden?1:0,item.id),logAction(body.hidden?'photo:hide':'photo:show',item.caption||'Фото клуба')]);
   return reload();
  }
  if(path==='/api/bootstrap')return reply(await bootstrap(db,account));
  if(path==='/api/apply'){
   if(account.role!=='guest'||account.inactive)fail('DENIED',403);
   const nickname=clean(body.nickname,41),note=clean(body.note??'',400);
   if(!validNick(nickname)||note===null)fail('INVALID');
   if(await first(db,'SELECT id FROM members WHERE nickname=?',nickname))fail('CONFLICT',409);
   const result=await stmt(db,"INSERT INTO rc4_applications(telegram_id,nickname,note) VALUES(?,?,?) ON CONFLICT(telegram_id) DO UPDATE SET nickname=excluded.nickname,note=excluded.note,status='pending',created_at=CURRENT_TIMESTAMP,decided_at=NULL,decided_by=NULL,decision_id=NULL WHERE rc4_applications.status='rejected'",account.id,nickname,note).run();
   if(result.meta?.changes!==1)fail('CONFLICT',409);
   return reply(await bootstrap(db,account));
  }
  if(path==='/api/application/decide'){
   permit(account,'recruit');if(!validRecordId(body.id)||!['approved','rejected'].includes(body.decision))fail('INVALID');
   const app=await first(db,"SELECT id,nickname,telegram_id,status FROM rc4_applications WHERE id=?",body.id);
   if(!app||app.status!=='pending')fail('CONFLICT',409);
   const decisionId=crypto.randomUUID(),batch=[];
   if(body.decision==='approved')batch.push(stmt(db,"INSERT INTO members(nickname,telegram_id) SELECT nickname,telegram_id FROM rc4_applications WHERE id=? AND status='pending'",body.id));
   batch.push(stmt(db,"UPDATE rc4_applications SET status=?,decided_at=CURRENT_TIMESTAMP,decided_by=?,decision_id=? WHERE id=? AND status='pending'",body.decision,account.id,decisionId,body.id));
   batch.push(stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,?,nickname FROM rc4_applications WHERE id=? AND decision_id=?",account.id,'application:'+body.decision,body.id,decisionId));
   batch.push(stmt(db,'INSERT INTO rc4_notices(recipient,message) SELECT telegram_id,? FROM rc4_applications WHERE id=? AND decision_id=?',body.decision==='approved'?'Заявка одобрена. Состав и сборы уже доступны в приложении.':'Заявка отклонена. Если нужно, подай новую заявку в приложении.',body.id,decisionId));
   const out=await db.batch(batch);if(out[body.decision==='approved'?1:0].meta?.changes!==1)fail('CONFLICT',409);
   await notice(app.telegram_id,body.decision==='approved'?'Заявка одобрена. Состав и сборы уже доступны в приложении.':'Заявка отклонена. Если нужно, подай новую заявку в приложении.');
   return reply(await bootstrap(db,account));
  }
  if(path==='/api/record'){
   const category=body.category,title=clean(body.title,120),detail=clean(body.detail??'',1000),amount=body.amount??0;
   if(!categories.includes(category)||!title||detail===null||!Number.isSafeInteger(amount)||Math.abs(amount)>1000000000||(category==='finance'?amount===0:amount!==0))fail('INVALID');
   permit(account,({finance:'finance',fleet:'assets',storage:'assets',documents:'docs',events:'events',awards:'awards'})[category]);
   const kind=clean(body.kind??'Прочее',40),memberId=body.memberId??null;
   if(!kind||(memberId!==null&&(!validRecordId(memberId)||!await first(db,'SELECT id FROM members WHERE id=?',memberId))))fail('INVALID');
   await db.batch([stmt(db,'INSERT INTO management(category,title,detail,amount,actor) VALUES(?,?,?,?,?)',category,title,detail,amount,account.id),
    ...(category==='finance'?[stmt(db,'INSERT INTO rc4_finance_meta(record_id,kind,member_id) VALUES(last_insert_rowid(),?,?)',kind,memberId)]:[]),logAction('management:'+category,title)]);
   return reply(await bootstrap(db,account));
  }

  if(path==='/api/rank/create'){
   founderOnly(account);const name=clean(body.name,40),position=body.position;
   if(!name||!Number.isSafeInteger(position)||position<1||position>1000)fail('INVALID');
   await db.batch([stmt(db,'INSERT INTO rc4_ranks(name,position) VALUES(?,?)',name,position),stmt(db,'INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)',account.id,'rank:create',name)]);
   return reply(await bootstrap(db,account));
  }
  if(path==='/api/rank/assign'){
   founderOnly(account);const {memberId,rankId}=body;
   if(!validRecordId(memberId)||!(rankId===null||validRecordId(rankId)))fail('INVALID');
   const m=await first(db,'SELECT id,nickname FROM members WHERE id=? AND active=1',memberId);
   if(!m)fail('NOT_FOUND',404);
   const r=rankId===null?null:await first(db,'SELECT id,name FROM rc4_ranks WHERE id=?',rankId);
   if(rankId!==null&&!r)fail('NOT_FOUND',404);
   const change=r?stmt(db,'INSERT INTO rc4_member_ranks(member_id,rank_id) VALUES(?,?) ON CONFLICT(member_id) DO UPDATE SET rank_id=excluded.rank_id,updated_at=CURRENT_TIMESTAMP',memberId,r.id):stmt(db,'DELETE FROM rc4_member_ranks WHERE member_id=?',memberId);
   await db.batch([change,stmt(db,'INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)',account.id,'rank:assign',m.nickname+' — '+(r?.name||'без ранга'))]);
   return reply(await bootstrap(db,await getAccount(c,identity)));
  }
  if(path==='/api/poll/create'){
   permit(account,'events');const question=clean(body.question,120),detail=clean(body.detail??'',400);
   const options=Array.isArray(body.options)?body.options.map(o=>clean(o,80)):null;
   if(!question||detail===null||!options||options.length<2||options.length>6||options.some(o=>!o)||new Set(options.map(o=>o.toLowerCase())).size!==options.length)fail('INVALID');
   const id=crypto.randomUUID();
   await db.batch([stmt(db,'INSERT INTO rc4_polls(id,question,detail,actor) VALUES(?,?,?,?)',id,question,detail,account.id),...options.map((option,i)=>stmt(db,'INSERT INTO rc4_poll_options(poll_id,label,position) VALUES(?,?,?)',id,option,i)),stmt(db,'INSERT INTO member_log(actor,action,detail) VALUES(?,?,?)',account.id,'poll:create',question)]);
   return reply(await bootstrap(db,account));
  }
  if(path==='/api/poll/vote'){
   memberOnly(account);const {pollId,optionId}=body;
   if(!validPollId(pollId)||!validRecordId(optionId))fail('INVALID');
   const res=await stmt(db,`INSERT OR IGNORE INTO rc4_poll_votes(poll_id,option_id,telegram_id)
    SELECT p.id,o.id,? FROM rc4_polls p JOIN rc4_poll_options o ON o.poll_id=p.id WHERE p.id=? AND p.status='open' AND o.id=? AND (?=1 OR EXISTS(SELECT 1 FROM members WHERE telegram_id=? AND active=1))`,account.id,pollId,optionId,account.role==='founder'?1:0,account.id).run();
   if(res.meta?.changes!==1)fail('CONFLICT',409);
   return reply(await bootstrap(db,account));
  }
  if(path==='/api/poll/close'){
   permit(account,'events');if(!validPollId(body.pollId))fail('INVALID');
   const nonce=crypto.randomUUID(),out=await db.batch([stmt(db,"UPDATE rc4_polls SET status='closed',closed_at=CURRENT_TIMESTAMP,close_nonce=? WHERE id=? AND status='open'",nonce,body.pollId),
    stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'poll:close',question FROM rc4_polls WHERE id=? AND close_nonce=?",account.id,body.pollId,nonce)]);
   if(out[0].meta?.changes!==1)fail('CONFLICT',409);
   return reply(await bootstrap(db,account));
  }
  if(path==='/api/staff'){
   founderOnly(account);
   const id=body.memberId,p=body.permissions;
   if(!validRecordId(id)||!Array.isArray(p)||p.length>PERMISSIONS.length||p.some(x=>!PERMISSIONS.includes(x)))fail('INVALID');
   const m=await first(db,'SELECT * FROM members WHERE id=? AND active=1',id);
   if(!m||m.role==='founder'||m.telegram_id===c.owner||Object.hasOwn(c.founders,m.telegram_id))fail('DENIED',403);
   await db.batch([stmt(db,'INSERT INTO rc4_staff(member_id,permissions) VALUES(?,?) ON CONFLICT(member_id) DO UPDATE SET permissions=excluded.permissions,updated_at=CURRENT_TIMESTAMP',id,[...new Set(p)].sort().join(',')),logAction('staff',m.nickname+' · '+p.join(', '))]);
   return reload();
  }
  if(path==='/api/owner/enroll'){
   founderOnly(account);if(account.memberId)fail('CONFLICT',409);
   const nick=clean(body.nickname,41);if(!validNick(nick))fail('INVALID');
   await db.batch([stmt(db,"INSERT INTO members(nickname,telegram_id,role) VALUES(?,?,'founder')",nick,account.id),logAction('owner:enroll',nick)]);
   return reload();
  }
  if(path==='/api/profile/edit'){
   memberOnly(account);if(!account.memberId)fail('DENIED',403);
   const bio=clean(body.bio??'',250);if(bio===null)fail('INVALID');
   await stmt(db,'INSERT INTO rc4_profiles(member_id,bio) VALUES(?,?) ON CONFLICT(member_id) DO UPDATE SET bio=excluded.bio,updated_at=CURRENT_TIMESTAMP',account.memberId,bio).run();
   return reload();
  }
  if(path==='/api/member/edit'){
   founderOnly(account);
   const id=body.memberId,nickname=clean(body.nickname,41),duty=clean(body.duty??'',60);
   if(!validRecordId(id)||!validNick(nickname)||duty===null)fail('INVALID');
   if(!await first(db,'SELECT id FROM members WHERE id=? AND active=1',id))fail('NOT_FOUND',404);
   await db.batch([stmt(db,'UPDATE members SET nickname=? WHERE id=?',nickname,id),stmt(db,'INSERT INTO rc4_profiles(member_id,duty) VALUES(?,?) ON CONFLICT(member_id) DO UPDATE SET duty=excluded.duty,updated_at=CURRENT_TIMESTAMP',id,duty),logAction('member:edit',nickname)]);
   return reload();
  }
  if(path==='/api/card/check'){
   memberOnly(account);
   const code=clean(body.code,40),match=/^RC-TLT-(\d{1,12})$/i.exec(code||'');
   if(!match)fail('INVALID');
   const m=await first(db,'SELECT m.id,m.nickname,m.active,r.name AS rankName,m.created_at FROM members m LEFT JOIN rc4_member_ranks mr ON mr.member_id=m.id LEFT JOIN rc4_ranks r ON r.id=mr.rank_id WHERE m.id=?',Number(match[1]));
   if(!m||!m.active)return reply({valid:false});
   return reply({valid:true,card:m});
  }
  if(path==='/api/theme'){
   if(!['amber','ice','mint'].includes(body.theme))fail('INVALID');
   await stmt(db,'INSERT INTO rc4_theme(telegram_id,theme) VALUES(?,?) ON CONFLICT(telegram_id) DO UPDATE SET theme=excluded.theme',account.id,body.theme).run();return reload();
  }
  if(path==='/api/inbox/read'){
   await stmt(db,'UPDATE rc4_notices SET seen=1 WHERE recipient=? AND seen=0 AND id<=?',account.id,Number.isSafeInteger(body.through)?body.through:0).run();return reload();
  }
  if(path==='/api/asset/save'){
   permit(account,'assets');
   const {id,kind,quantity,custodian=null,revision}=body,name=clean(body.name,100),tag=clean(body.tag??'',40),location=clean(body.location??'',100),notes=clean(body.notes??'',250),status=body.status;
   if(!['fleet','storage'].includes(kind)||!name||tag===null||location===null||notes===null||!['available','assigned','repair','archived'].includes(status)||!Number.isInteger(quantity)||quantity<0||quantity>1000000000||kind==='fleet'&&quantity!==1||custodian!==null&&!validRecordId(custodian)||status==='assigned'&&custodian===null||status!=='assigned'&&custodian!==null)fail('INVALID');
   if(custodian!==null&&!await first(db,'SELECT id FROM members WHERE id=? AND active=1',custodian))fail('INVALID');
   if(id==null){
    await db.batch([stmt(db,'INSERT INTO rc4_assets(kind,name,tag,quantity,location,custodian,status,notes) VALUES(?,?,?,?,?,?,?,?)',kind,name,tag,quantity,location,custodian,status,notes),stmt(db,'INSERT INTO rc4_asset_moves(asset_id,delta,reason,actor) VALUES(last_insert_rowid(),?,?,?)',quantity,'Начальный остаток',account.id),logAction('asset:add',name)]);
   }else{
    if(!validRecordId(id)||!Number.isInteger(revision))fail('INVALID');
    const old=await first(db,'SELECT * FROM rc4_assets WHERE id=?',id);
    if(!old||old.revision!==revision||old.kind!==kind||old.quantity!==quantity)fail('CONFLICT',409);
    const out=await db.batch([stmt(db,'UPDATE rc4_assets SET name=?,tag=?,location=?,custodian=?,status=?,notes=?,revision=revision+1 WHERE id=? AND revision=?',name,tag,location,custodian,status,notes,id,revision),stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'asset:edit',? WHERE changes()=1",account.id,name)]);
    if(!out[0].meta.changes)fail('CONFLICT',409);
   }
   return reload();
  }
  if(path==='/api/asset/move'){
   permit(account,'assets');
   const {id,delta,revision}=body,reason=clean(body.reason,150);
   if(!validRecordId(id)||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000000||!Number.isInteger(revision)||!reason)fail('INVALID');
   const out=await db.batch([stmt(db,"UPDATE rc4_assets SET quantity=quantity+?,revision=revision+1 WHERE id=? AND revision=? AND kind='storage' AND status<>'archived' AND quantity+? BETWEEN 0 AND 1000000000",delta,id,revision,delta),stmt(db,'INSERT INTO rc4_asset_moves(asset_id,delta,reason,actor) SELECT ?,?,?,? WHERE changes()=1',id,delta,reason,account.id),stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'asset:move',? WHERE changes()=1",account.id,reason)]);
   if(!out[0].meta.changes)fail('CONFLICT',409);return reload();
  }
  if(path==='/api/finance/reverse'){
   permit(account,'finance');
   const id=body.id,reason=clean(body.reason,150);if(!validRecordId(id)||!reason)fail('INVALID');
   const old=await first(db,"SELECT m.*,f.reversal_of FROM management m LEFT JOIN rc4_finance_meta f ON f.record_id=m.id WHERE m.id=? AND m.category='finance'",id);
   if(!old||old.reversal_of||await first(db,'SELECT record_id FROM rc4_reversals WHERE record_id=?',id))fail('CONFLICT',409);
   await db.batch([stmt(db,"INSERT INTO management(category,title,detail,amount,actor) VALUES('finance',?,?,?,?)",'Коррекция · '+old.title.slice(0,100),reason,-old.amount,account.id),stmt(db,'INSERT INTO rc4_reversals(record_id,reversal_id) VALUES(?,last_insert_rowid())',id),stmt(db,"INSERT INTO rc4_finance_meta(record_id,kind,reversal_of) SELECT reversal_id,'Коррекция',record_id FROM rc4_reversals WHERE record_id=?",id),logAction('finance:reverse',String(id)+' · '+reason)]);
   return reload();
  }
  if(path==='/api/document/save'){
   permit(account,'docs');
   const {id,revision,visibility,archived=false}=body,title=clean(body.title,100),content=clean(body.content,4000);
   if(!title||!content||!['staff','club'].includes(visibility)||typeof archived!=='boolean')fail('INVALID');
   if(id==null){await db.batch([stmt(db,'INSERT INTO rc4_documents(title,content,visibility,archived) VALUES(?,?,?,?)',title,content,visibility,archived?1:0),logAction('document:add',title)])}
   else{
    if(!validRecordId(id)||!Number.isInteger(revision))fail('INVALID');
    const out=await db.batch([stmt(db,'UPDATE rc4_documents SET title=?,content=?,visibility=?,archived=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?',title,content,visibility,archived?1:0,id,revision),stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'document:edit',? WHERE changes()=1",account.id,title)]);
    if(!out[0].meta.changes)fail('CONFLICT',409);
   }
   return reload();
  }
  if(path==='/api/rank/edit'){
   founderOnly(account);const id=body.id,name=clean(body.name,40),position=body.position;
   if(!validRecordId(id)||!name||!Number.isInteger(position)||position<1||position>1000)fail('INVALID');
   const out=await db.batch([stmt(db,'UPDATE rc4_ranks SET name=?,position=? WHERE id=?',name,position,id),stmt(db,"INSERT INTO member_log(actor,action,detail) SELECT ?,'rank:edit',? WHERE changes()=1",account.id,name)]);
   if(!out[0].meta.changes)fail('NOT_FOUND',404);return reload();
  }
  if(path==='/api/backup/image'){
   founderOnly(account);
   if(!validPollId(body.id))fail('INVALID');
   const local=await first(db,'SELECT jpeg FROM rc4_photo_data WHERE id=?',body.id);
   const image=local?new Uint8Array(local.jpeg):new Uint8Array(await (await env.BUCKET?.get('club/'+body.id+'.jpg'))?.arrayBuffer?.()||[]);
   if(!image.length)fail('NOT_FOUND',404);
   let raw='';for(let i=0;i<image.length;i+=8192)raw+=String.fromCharCode(...image.subarray(i,i+8192));
   return reply({id:body.id,jpeg:btoa(raw)});
  }
  if(path==='/api/backup'){
   founderOnly(account);
   const tables=['members','management','member_log','rc4_applications','rc4_ranks','rc4_member_ranks','rc4_polls','rc4_poll_options','rc4_poll_votes','rc4_meets','rc4_signups','rc4_honors','rc4_photos','rc4_alerts','rc4_staff','rc4_profiles','rc4_assets','rc4_asset_moves','rc4_finance_meta','rc4_reversals','rc4_documents','rc4_notices','rc4_theme'];
   const out=await db.batch(tables.map(t=>stmt(db,'SELECT * FROM '+t+' ORDER BY 1 LIMIT 10001')));
   if(out.some(r=>r.results.length>10000))fail('CONFLICT',409);
   return reply({version:VERSION,format:'rockstar-backup-v1',createdAt:new Date().toISOString(),tables:Object.fromEntries(tables.map((t,i)=>[t,out[i].results]))});
  }
  fail('NOT_FOUND',404);
 }catch(e){
  if(e instanceof AppError)return reply({code:e.code,message:e.message},e.status);
  if(/UNIQUE constraint|SQLITE_CONSTRAINT/i.test(String(e?.message)))return reply({code:'CONFLICT',message:errors.CONFLICT},409);
  // Never log initData, bearer tokens, private record content, or secrets.
  console.warn('RC4 database or internal operation failed');
  return reply({code:'DB_UNAVAILABLE',message:errors.DB_UNAVAILABLE},503);
 }
}
