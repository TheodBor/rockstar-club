// Telegram identity is verified only by the configured backend.
let verifiedAccount=null, sessionToken=null;
function authPanel(){
 el('p','Проверка личности Telegram. Не подтверждает игровой ник или членство в BLACK RUSSIA.');
 const input=el('input','');input.placeholder='https://your-worker.workers.dev';input.value=window.ROCKSTAR_WORKER_URL||'';input.readOnly=true;
 const status=el('p',verifiedAccount?'Проверен Telegram ID: '+verifiedAccount.id+' • '+verifiedAccount.role:'Личность не проверена');
 const b=el('button','Проверить Telegram');b.onclick=async()=>{b.disabled=true;verifiedAccount=null;sessionToken=null;try{
 if(!window.ROCKSTAR_WORKER_URL)throw Error('Адрес сервера не настроен владельцем');const u=new URL(window.ROCKSTAR_WORKER_URL);if(u.protocol!=='https:'||!u.hostname.endsWith('.workers.dev')||u.pathname!=='/'||u.search||u.hash||u.username||u.password||u.port)throw Error('Нужен HTTPS адрес Worker');
 const initData=window.Telegram?.WebApp?.initData;if(!initData)throw Error('Откройте приложение через Telegram');
 const r=await fetch(u.origin+'/auth/telegram',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData}),cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'Ошибка проверки');if(!d.session)throw Error("Сервер D1 и сессии не настроены");verifiedAccount=d.account;sessionToken=d.session;localStorage.setItem('rc-auth-url',u.origin);status.textContent='Проверен Telegram ID: '+d.account.id+' • '+d.account.role;
 }catch(e){status.textContent=e.message}finally{b.disabled=false}};
 const out=el('button','Очистить результат');out.onclick=()=>{verifiedAccount=null;sessionToken=null;status.textContent='Личность не проверена'};
 el('p','Сессия действует один час и хранится только в памяти. После перезагрузки откройте Mini App заново.');
}
