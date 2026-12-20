
const tg=window.Telegram?.WebApp;try{tg?.ready?.();tg?.expand?.();tg?.setHeaderColor?.('#111214');tg?.setBackgroundColor?.('#111214')}catch{}
const defaults={members:['Yarik_Ivanov'],cars:[],property:[],money:[],archive:''};let db;try{db={...defaults,...JSON.parse(localStorage.getItem('rockstar-v1')||'{}')}}catch{db=defaults}db.ids=db.ids||{};db.nextId=Math.max(2,Number(db.nextId)||2,...Object.values(db.ids).filter(Number.isSafeInteger));function ensureIds(){for(const n of db.members){if(!Object.hasOwn(db.ids,n))Object.defineProperty(db.ids,n,{value:++db.nextId,enumerable:true,writable:true,configurable:true})}}ensureIds();let tab='Главная';const legacyTabs=['Главная','Состав','Автопарк','Казна','Имущество','Архив','Удостоверения','Заявки','Ранги','Уведомления','Отчёт','Журнал','Галерея','Награды','Голосования','Резерв','Оформление','CONNECT','Облако','Аккаунт','Реестр','Управление'];const tabs=[['Главная','Главная','home'],['Реестр','Семья','people'],['Управление','Управление','wallet'],['Аккаунт','Профиль','user'],['Ещё','Ещё','more']];const root=document.getElementById('content');function el(tag,txt,parent=root){const e=document.createElement(tag);e.textContent=txt;parent.append(e);return e}function save(){ensureIds();db.log=db.log||[];db.log.push(new Date().toISOString()+' — изменение: '+tab);try{localStorage.setItem('rockstar-v1',JSON.stringify(db))}catch{alert('Не удалось сохранить данные на устройстве')}}
function go(t){tab=t;render();window.scrollTo?.(0,0)}
function icon(name,parent){const i=el('i','',parent);i.dataset.icon=name;i.className='nav-icon';return i}
function pageButton(t,title,description,ico,parent){
 const b=el('button','',parent);b.className='page-button';icon(ico,b);const copy=el('span','',b);el('strong',title,copy);el('small',description,copy);b.onclick=()=>go(t);return b
}
function drawHome(){
 const hero=el('div','');hero.className='hero';
 el('small','TOLYATTI · СЕРВЕР 61',hero);el('h2','Территория семьи',hero);
 el('p','ROCKSTAR CLUB DIGITAL',hero);
 const panel=el('div','');panel.className='profile-card';
 if(verifiedAccount){
  el('h3','Доступ подтверждён',panel);
  el('p',roleTitle()+' • серверный аккаунт',panel);
  const b=el('button','Мой профиль',panel);b.className='secondary';b.onclick=()=>go('Аккаунт');
 }else{
  el('h3',authBusy?'Подключаемся к клубу…':localIdentity?.ok?'Твой профиль доступен':'Добро пожаловать',panel);
  el('p',authMessage||'Войди через Telegram, чтобы открыть общие разделы.',panel);
  if(hasTelegram()){const b=el('button','Открыть мой профиль',panel);b.className='primary';b.onclick=()=>go('Аккаунт');}
  else openBotLink(panel);
 }
 el('h3','Разделы клуба').className='section-title';
 const grid=el('div','');grid.className='quick-grid';
 pageButton('Реестр','Состав семьи','Участники и удостоверения','people',grid);
 pageButton('Управление','Управление','Казна, автопарк и события','wallet',grid);
 pageButton('Аккаунт','Мой профиль','Вход через Telegram','user',grid);
 pageButton('Ещё','Ещё','Настройки и архив','more',grid);
}
function morePanel(){
 const grid=el('div','');grid.className='more-grid';
 pageButton('Резерв','Резервная копия','Сохранение данных','download',grid);
 pageButton('Оформление','Оформление','Цветовая тема','tune',grid);
 pageButton('Локальный архив','Локальный архив','Записи на этом устройстве','box',grid);
 pageButton('CONNECT','BLACK RUSSIA CONNECT','Интеграция в разработке','link',grid);
}
function render(){
 const nav=document.getElementById('nav');nav.replaceChildren();
 const current=tabs.some(x=>x[0]===tab)?tab:'Ещё';
 for(const [route,title,ico] of tabs){const b=el('button','',nav);b.className=route===current?'active':'';if(route===current)b.setAttribute('aria-current','page');icon(ico,b);el('span',title,b);b.onclick=()=>go(route)}
 const account=document.getElementById('account-state');account.textContent=verifiedAccount?'Профиль':authBusy?'Вход…':'Войти';account.classList.toggle('verified',Boolean(verifiedAccount));account.onclick=()=>go('Аккаунт');
 root.replaceChildren();
 if(tab==='Главная'){drawHome()}
 else{
  if(current==='Ещё'&&tab!=='Ещё'){const back=el('button','‹ Все разделы');back.className='back-button';back.onclick=()=>go('Ещё')}
  el('h2',tab==='Реестр'?'Семья':tab==='Аккаунт'?'Профиль':tab);
  if(tab==='Ещё'){morePanel()}
  else if(['Управление','Реестр'].includes(tab)&&!verifiedAccount){
   const panel=el('div','');panel.className='profile-card';el('p',authBusy?'Проверяем подключение…':'Для доступа к общим данным нужен вход через Telegram.',panel);
   const b=el('button','Перейти к профилю',panel);b.className='primary';b.onclick=()=>go('Аккаунт');
  }
  else if(!extra())legacyPage();
 }
 try{drawIcons()}catch{}
}
function legacyPage(){
if(tab==='Архив'){let a=el('textarea','');a.value=db.archive;a.onchange=()=>{db.archive=a.value;save()};return}let key={'Состав':'members','Автопарк':'cars','Казна':'money','Имущество':'property'}[tab];if(key==='members'){el('article','Alex_Menshikov — основатель');el('article','Tyler_Lopez — основатель')}db[key].forEach((v,i)=>{let a=el('article','');el('span',key==='money'?v.label+': '+v.amount+' ₽':v,a);let b=el('button','Удалить',a);b.onclick=()=>{if(confirm('Удалить запись?')){db[key].splice(i,1);save();render()}}});let f=el('form','');let input=el('input','',f);input.placeholder=key==='members'?'Игровой ник':key==='money'?'Описание операции':'Название';input.required=true;let amount;if(key==='money'){amount=el('input','',f);amount.type='number';amount.step='1';amount.required=true;amount.placeholder='Сумма (+ доход, − расход)'}let b=el('button','Добавить',f);b.className='primary';f.onsubmit=e=>{e.preventDefault();if(!input.value.trim())return;if(key==='members'&&(!/^[A-Za-z0-9_]{3,32}$/.test(input.value.trim())||['Alex_Menshikov','Tyler_Lopez',...db.members].some(n=>n.toLowerCase()===input.value.trim().toLowerCase()))){alert('Проверьте ник: допустимы латинские буквы, цифры и подчёркивание; дубликаты запрещены.');return}if(key==='money'&&(!Number.isSafeInteger(Number(amount.value))||Number(amount.value)===0)){alert('Введите ненулевую целую сумму');return}db[key].push(key==='money'?{label:input.value.trim(),amount:Number(amount.value)}:input.value.trim());save();render()}}

function extra(){if(tab==='Управление'){managementPanel();return true}if(tab==='Реестр'){membersPanel();return true}if(tab==='Аккаунт'){authPanel();return true}if(tab==='Локальный архив'){el('p','Старые данные на этом устройстве. Не являются общими данными семьи.');for(const t of legacyTabs.filter(t=>!['Главная','Аккаунт','Реестр','Управление','CONNECT','Облако','Резерв','Оформление'].includes(t)))el('button',t).onclick=()=>{tab=t;render()};return true}if(tab==='CONNECT'){connectPanel();return true}
const fields={'Заявки':['Ник кандидата','Статус / решение'],'Ранги':['Ник','Ранг'],'Уведомления':['Заголовок','Текст (локальный черновик)'],'Галерея':['Название','HTTPS-ссылка на фото'],'Награды':['Ник','Награда'],'Голосования':['Вопрос','Варианты ответа']};
if(tab==='Удостоверения'){['Alex_Menshikov','Tyler_Lopez',...db.members].forEach((n,i)=>{let a=el('article','');el('strong',n,a);el('small',(i<2?'Основатель':'Участник')+' • RC-'+String(i<2?i+1:db.ids[n]).padStart(4,'0')+' (демо)',a)});return true}
if(tab==='Отчёт'){let income=db.money.filter(x=>x.amount>0).reduce((s,x)=>s+x.amount,0),expense=-db.money.filter(x=>x.amount<0).reduce((s,x)=>s+x.amount,0);[['Доход',income],['Расход',expense],['Баланс',income-expense]].forEach(([n,v])=>el('p',n+': '+v.toLocaleString('ru-RU')+' ₽'));return true}
if(tab==='Журнал'){el('p','Локальный журнал, не защищён от изменений.');(db.log||[]).slice().reverse().forEach(x=>el('p',x));return true}
if(tab==='Резерв'){let b=el('button','Экспорт JSON');b.onclick=()=>{let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db,null,2)],{type:'application/json'}));a.download='rockstar-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};el('p','Экспорт и восстановление только локального архива. Серверные данные не затрагиваются.');restorePanel();return true}
if(tab==='Оформление'){['Тёмная','Графитовая'].forEach((n,i)=>{let b=el('button',n);b.onclick=()=>{db.theme=i;document.body.classList.toggle('graphite',Boolean(i));save()}});return true}
if(!fields[tab])return false;let key=tab;db.extra=db.extra||{};let rows=db.extra[key]||(db.extra[key]=[]);rows.forEach((v,i)=>{let a=el('article','');let box=el('div','',a);el('strong',v[0],box);el('p',v[1],box);if(key==='Галерея'&&/^https:\/\//i.test(v[1])){let im=el('img','',box);im.src=v[1];im.alt=v[0];im.style.maxWidth='100%';im.referrerPolicy='no-referrer'}if(key==='Голосования'){let opts=v[1].split(',').map(x=>x.trim()).filter(Boolean);opts.forEach(o=>{let b=el('button',o+(v[2]===o?' ✓':''),box);b.onclick=()=>{v[2]=o;save();render()}})}let b=el('button','Удалить',a);b.onclick=()=>{rows.splice(i,1);save();render()}});let f=el('form','');let inputs=fields[key].map(n=>{let a=el('input','',f);a.placeholder=n;a.required=true;return a});el('button','Добавить',f).className='primary';f.onsubmit=e=>{e.preventDefault();rows.push(inputs.map(x=>x.value.trim()));save();render()};if(key==='Голосования')el('p','Варианты через запятую. Голос только на этом устройстве.');return true
}
document.body.classList.toggle('graphite',Boolean(db.theme));render();if(hasTelegram())signIn();