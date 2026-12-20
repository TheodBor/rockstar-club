// Telegram Mini Apps public Ed25519 verification, bound to this bot.
// See https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
// This browser-side result is DISPLAY ONLY. Never grant a server role from it.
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
