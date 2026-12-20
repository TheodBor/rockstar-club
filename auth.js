// Access and roles come only from the existing trusted Club Worker.
// Raw Telegram initData is never persisted and is sent only to that Worker.
let verifiedAccount=null, sessionToken=null, authBusy=false, authMessage='';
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
 if(status===401)return 'Telegram не подтвердил вход. Закрой Mini App полностью и открой его из меню бота. Если ошибка повторится, сообщи руководителю.';
 if(status===403)return data?.error==='Origin denied'?'Сервер не разрешает адрес приложения. Сообщи руководителю.':'Твой аккаунт пока не допущен к общему реестру. Обратись к руководителю.';
 if(status>=500)return 'Сервер клуба пока недоступен или не настроен. Попробуй позже.';
 return 'Не удалось войти. Попробуй ещё раз.';
}
async function signIn(){
 if(authBusy||verifiedAccount)return;
 if(!hasTelegram()){authMessage='Профиль доступен при открытии из Telegram.';render();return;}
 authBusy=true;authMessage='';verifiedAccount=null;sessionToken=null;render();
 const ctrl=new AbortController();const timeout=setTimeout(()=>ctrl.abort(),12000);
 try{
  const r=await fetch(serverOrigin()+'/auth/telegram',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData:window.Telegram.WebApp.initData}),signal:ctrl.signal,cache:'no-store',credentials:'omit',redirect:'error'});
  let d;try{d=await r.json()}catch{throw Error('Сервер вернул неизвестный ответ. Сообщи руководителю.')}
  if(!r.ok)throw Error(authError(r.status,d));
  if(typeof d.session!=='string'||!d.session||!d.account||!['founder','member'].includes(d.account.role)||!/^\d{1,16}$/.test(String(d.account.id)))throw Error('Сервер не выдал сессию. Требуется настройка Cloudflare.');
  verifiedAccount=d.account;sessionToken=d.session;
 }catch(e){authMessage=e instanceof TypeError||e.name==='AbortError'?'Не удалось связаться с сервером клуба. Проверь интернет и повтори вход.':e.message;}
 finally{clearTimeout(timeout);authBusy=false;render();}
}
function signOut(){verifiedAccount=null;sessionToken=null;authMessage='Ты вышел из профиля.';render()}
function authPanel(){
 const card=el('div','');card.className='profile-card';
 el('small','Telegram',card).className='muted';
 if(verifiedAccount){
  el('h3',roleTitle(),card);
  el('p','Telegram ID: '+verifiedAccount.id,card);
  const out=el('button','Выйти из профиля',card);out.className='secondary';out.onclick=signOut;
  el('p','Сессия подтверждена сервером. Игровой персонаж пока не синхронизирован.',card);
 }else{
  el('h3',authBusy?'Подключаемся…':'Вход в клуб',card);
  el('p',authMessage||'Открой приложение через меню Telegram-бота.',card);
  if(hasTelegram()){const btn=el('button',authBusy?'Проверяем…':'Войти через Telegram',card);btn.className='primary';btn.disabled=authBusy;btn.onclick=signIn;}
  else openBotLink(card);
 }
}
