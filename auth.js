// Only the Club Worker can provide a server session and membership rights.
// The personal page can display locally verified Telegram identity even when that service is unavailable.
let verifiedAccount=null,sessionToken=null,authBusy=false,authMessage='',localIdentity=null,authCode='',authAttempt=0;
function serverOrigin(){
 const configured=window.ROCKSTAR_WORKER_URL;
 if(!configured)throw Error('Сервер клуба ещё не настроен.');
 const u=new URL(configured);
 if(u.origin!==configured||u.protocol!=='https:'||!u.hostname.endsWith('.workers.dev')||u.username||u.password||u.port)throw Error('Неверный адрес сервера клуба.');
 return u.origin;
}
function hasTelegram(){return Boolean(window.Telegram?.WebApp?.initData)}
function openBotLink(parent){
 const a=el('a','Открыть бота в Telegram',parent);a.href='https://t.me/RockstarClub_BR_bot';a.className='primary link-button';a.rel='noopener noreferrer';
}
function roleTitle(){return verifiedAccount?.role==='founder'?'Основатель':'Участник'}
function authError(status,data){
 if(status===401){
  authCode=localIdentity?.ok?'RC-AUTH-SERVER':'RC-AUTH-401';
  if(data?.code==='EXPIRED_INIT'||(localIdentity?.ok&&localIdentity.age>300))return 'Данные входа устарели для старого сервера. Личный профиль остаётся доступен. Для общего доступа открой Mini App заново.';
  if(localIdentity?.ok&&localIdentity.fresh)return 'Telegram подтвердил личность на устройстве, но сервер клуба отклонил сессию. Требуется исправление серверной авторизации.';
  return 'Сервер клуба не подтвердил вход. Личный профиль доступен, общий доступ пока закрыт.';
 }
 if(status===403){authCode='RC-AUTH-403';return data?.error==='Origin denied'?'Сервер не разрешает адрес приложения.':'Аккаунт пока не допущен к общему реестру.'}
 if(status>=500){authCode='RC-AUTH-'+status;return 'Сервер клуба пока недоступен или не настроен.'}
 authCode='RC-AUTH-'+status;return 'Не удалось получить серверную сессию.';
}
async function signIn(){
 if(authBusy||verifiedAccount)return;
 if(!hasTelegram()){authMessage='Общие данные доступны при открытии из Telegram.';render();return;}
 const attempt=++authAttempt,raw=window.Telegram.WebApp.initData;
 authBusy=true;authMessage='';authCode='';verifiedAccount=null;sessionToken=null;render();
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),12000);
 // Check the public signature in parallel with the original authenticated request.
 const local=verifyTelegramPublic(raw).then(result=>{if(attempt===authAttempt){localIdentity=result;render()}return result}).catch(()=>null);
 try{
  const r=await fetch(serverOrigin()+'/auth/telegram',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData:raw}),signal:ctrl.signal,cache:'no-store',credentials:'omit',redirect:'error'});
  let d;try{d=await r.json()}catch{throw Error('Сервер вернул неизвестный ответ.')}
  await local;
  if(attempt!==authAttempt)return;
  if(!r.ok)throw Error(authError(r.status,d));
  if(typeof d.session!=='string'||!d.session||!d.account||!['founder','member'].includes(d.account.role)||!/^\d{1,16}$/.test(String(d.account.id)))throw Error('Сервер не выдал сессию. Требуется настройка Cloudflare.');
  // A locally verified signature is not authorization. The Worker response is required.
  if(localIdentity?.ok&&String(d.account.id)!==localIdentity.identity.id)throw Error('Ответ сервера относится к другому аккаунту.');
  verifiedAccount=d.account;sessionToken=d.session;
 }catch(e){if(attempt===authAttempt){await local;authMessage=e instanceof TypeError||e.name==='AbortError'?'Не удалось связаться с сервером клуба.':e.message;authCode=authCode||'RC-AUTH-NET';}}
 finally{clearTimeout(timeout);if(attempt===authAttempt){authBusy=false;render();}}
}
function signOut(){authAttempt++;verifiedAccount=null;sessionToken=null;localIdentity=null;authBusy=false;authMessage='Ты вышел из серверной сессии.';authCode='';render()}
function localNickPanel(parent){
 const identity=verifiedAccount||localIdentity?.identity;
 const key=identity?'rc-game-nick:'+identity.id:'rc-game-nick';
 const f=el('form','',parent);f.className='nickname-form';
 const label=el('label','Игровой ник',f),input=el('input','',label);
 input.placeholder='Имя_Фамилия';input.autocomplete='off';input.maxLength=41;input.disabled=authBusy;
 try{input.value=localStorage.getItem(key)||''}catch{}
 const save=el('button','Сохранить игровой ник',f);save.className='secondary';save.disabled=authBusy;
 const status=el('small','Хранится на этом устройстве. Игра пока не подключена.',f);
 f.onsubmit=e=>{e.preventDefault();const n=input.value.trim();if(n&&!/^[A-Za-z0-9_]{3,41}$/.test(n)){status.textContent='Используй латиницу, цифры и подчёркивание.';return}try{if(n)localStorage.setItem(key,n);else localStorage.removeItem(key);status.textContent='Ник сохранён на устройстве.'}catch{status.textContent='Не удалось сохранить ник на устройстве.'}};
}
function closeMiniApp(parent){
 if(typeof window.Telegram?.WebApp?.close!=='function')return;
 const b=el('button','Вернуться в бот',parent);b.className='secondary';b.onclick=()=>window.Telegram.WebApp.close();
}
function authPanel(){
 const card=el('div','');card.className='profile-card personal-card';
 const id=verifiedAccount||localIdentity?.identity||null;
 el('small','ЛИЧНЫЙ ПРОФИЛЬ',card).className='muted';
 el('h3',id?[id.firstName,id.lastName].filter(Boolean).join(' ')||'Профиль Telegram':'Мой профиль',card);
 if(id){el('p','Telegram ID: '+id.id,card);if(id.username)el('p','@'+id.username,card)}
 if(verifiedAccount){el('strong',roleTitle(),card).className='verified-text';el('p','Доступ к клубу подтверждён сервером.',card)}
 else if(localIdentity?.ok){el('p',localIdentity.fresh?'Подпись Telegram проверена на устройстве.':'Подпись Telegram проверена; данные входа устарели.',card).className='verified-text';el('p','Серверная роль ещё не подтверждена.',card)}
 else el('p','Локальный профиль. Данные клуба защищены серверной авторизацией.',card);
 localNickPanel(card);
 const access=el('div','');access.className='profile-card';
 el('h3',verifiedAccount?'Доступ к клубу':authBusy?'Проверяем сервер…':'Доступ к общим данным',access);
 if(verifiedAccount){
  el('p','Сессия подтверждена. Игровой персонаж пока не синхронизирован.',access);
  const out=el('button','Выйти из серверной сессии',access);out.className='secondary';out.onclick=signOut;
 }else{
  el('p',authMessage||'Общие разделы требуют подтверждения сервера.',access);
  if(authCode)el('small','Код: '+authCode,access).className='diagnostic-code';
  if(hasTelegram()){const btn=el('button',authBusy?'Проверяем…':'Проверить вход',access);btn.className='primary';btn.disabled=authBusy;btn.onclick=signIn;closeMiniApp(access);}
  else openBotLink(access);
 }
}
