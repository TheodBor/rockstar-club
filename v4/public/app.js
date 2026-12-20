'use strict';
const $=s=>document.querySelector(s), main=$('#main'), nav=$('.nav'), dialog=$('#dialog');
const tg=window.Telegram?.WebApp;
const key='rockstar.rc4.session';
let session='',state=null,page='home',activityTab='events',moreView='',requesting=false,toastTimer,loginSerial=0;
const labels={founder:'Основатель',member:'Участник',guest:'Гость'};
const categories={events:'Мероприятия',awards:'Достижения',finance:'Финансы',fleet:'Автопарк',storage:'Склад',documents:'Документы'};
const icons={events:'flag',awards:'award',finance:'wallet',fleet:'car',storage:'box',documents:'page'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const initials=x=>String(x||'RC').split(/[ _]+/).filter(Boolean).map(s=>s[0]).slice(0,2).join('').toUpperCase();
const money=n=>new Intl.NumberFormat('ru-RU').format(n)+' ₽';
const date=x=>{if(!x)return 'Не указано';const d=new Date(x.includes('T')?x:x.replace(' ','T')+'Z');return Number.isNaN(+d)?'Не указано':new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric'}).format(d)};
const recordName=x=>categories[x]||'Запись';
const readSession=()=>{try{return sessionStorage.getItem(key)||''}catch{return ''}};
function keepSession(s){session=s;try{s?sessionStorage.setItem(key,s):sessionStorage.removeItem(key)}catch{}}
function safeTG(fn){try{fn()}catch{}}
safeTG(()=>{tg?.ready();tg?.expand();tg?.setHeaderColor('#101113');tg?.setBackgroundColor('#101113');tg?.setBottomBarColor?.('#17181b')});
function toast(msg){const el=$('#toast');el.textContent=msg;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3200)}
function haptic(){safeTG(()=>tg?.HapticFeedback?.impactOccurred('light'))}
async function request(path,body={},withSession=true){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const headers={'Content-Type':'application/json'};
  if(withSession&&session)headers['Authorization']='Bearer '+session;
  const r=await fetch('/api/'+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',signal:ctrl.signal,credentials:'same-origin'});
  let data;try{data=await r.json()}catch{throw Object.assign(new Error('Сервис временно недоступен. Попробуйте позже.'),{code:'NETWORK'})}
  if(!r.ok||data.code)throw Object.assign(new Error(data.message||'Не удалось выполнить действие.'),{code:data.code,status:r.status});
  return data;
 }catch(e){if(e.name==='AbortError'||e instanceof TypeError)throw Object.assign(new Error('Не удалось подключиться. Проверьте интернет и повторите.'),{code:'NETWORK'});throw e}finally{clearTimeout(timer)}
}
function markNav(){document.querySelectorAll('nav button').forEach(b=>{const sel=b.dataset.page===page;b.classList.toggle('selected',sel);if(sel)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')})}
function navigate(p,sub=''){if(!state)return;if(dialog.open)dialog.close();page=p;moreView=sub;markNav();window.scrollTo(0,0);render()}
function setState(data){state=data;if(data.account.theme){document.documentElement.dataset.theme=data.account.theme}$('#avatar').textContent=initials(who(data.account));nav.hidden=false;markNav();render()}
function loading(){releasePhotos();state=null;nav.hidden=true;main.innerHTML='<section class="loading-card"><div class="spinner"></div><h1>Входим в клуб</h1><p>Проверяем подключение…</p></section>'}
function gate(title,message,code=''){state=null;nav.hidden=true;main.innerHTML='<section class="gate"><img src="/logo.webp" alt="ROCKSTAR CLUB"><h1>'+esc(title)+'</h1><p>'+esc(message)+'</p><div class="actions">'+(code==='NO_INIT'||code==='EXPIRED_INIT'?'<a class="primary" href="https://t.me/RockstarClub_BR_bot" target="_blank" rel="noopener noreferrer">Открыть бота</a>':'<button class="primary" data-action="login">Повторить подключение</button>')+(code==='EXPIRED_INIT'?'<button class="secondary" data-action="close-app">Закрыть Mini App</button>':'')+'</div></section>'}
async function login(){const serial=++loginSerial;loading();keepSession(readSession());try{
 if(!tg?.initData){keepSession('');gate('Открой клуб через Telegram','Перейди в чат с ботом и нажми ROCKSTAR CLUB рядом с полем сообщения.','NO_INIT');return}
 if(session){try{const d=await request('bootstrap');if(serial!==loginSerial)return;const wanted=tg?.initDataUnsafe?.user?.id;if(wanted&&String(wanted)===d.account.id){setState(d);return}keepSession('')}catch(e){if(e.status!==401)throw e;keepSession('')}}
 const initData=tg?.initData||'';
 const d=await request('auth',{initData},false);if(serial!==loginSerial)return;keepSession(d.session);delete d.session;setState(d);
 }catch(e){if(serial!==loginSerial)return;gate(e.code==='EXPIRED_INIT'?'Вход нужно обновить':e.code==='BAD_AUTH'?'Не удалось подтвердить вход':'Подключение не выполнено',e.message,e.code)}}
const heading=(title,desc='')=>'<h1 class="heading">'+esc(title)+'</h1>'+(desc?'<p class="lead">'+esc(desc)+'</p>':'');
const section=(title,button='',action='')=>'<div class="section-title"><h2>'+esc(title)+'</h2>'+(button?'<button data-action="'+action+'">'+esc(button)+'</button>':'')+'</div>';
const empty=(title,desc,icon='◇')=>'<div class="empty"><span class="bigicon">'+icon+'</span><strong>'+esc(title)+'</strong>'+esc(desc)+'</div>';
const pill=(text,style='')=>'<span class="pill '+style+'">'+esc(text)+'</span>';
const tile=(sym,title,desc,action)=>'<button class="tile" data-action="'+action+'"><span class="symbol">'+sym+'</span><b>'+esc(title)+'</b><span>'+esc(desc)+'</span></button>';
const row=(sym,title,desc,end='',action='')=>'<'+(action?'button':'div')+' class="row '+(action?'row-button':'')+'"'+(action?' data-action="'+action+'"':'')+'><span class="row-icon">'+(drawings[sym]?icon(sym):esc(sym))+'</span><span class="row-info"><strong>'+esc(title)+'</strong><small>'+esc(desc)+'</small></span>'+(end?'<span class="end">'+end+'</span>':'')+'</'+(action?'button':'div')+'>';
const list=items=>'<div class="list">'+items.join('')+'</div>';
const founder=()=>state?.account.role==='founder';
const can=p=>founder()||(!guest()&&(state?.account.permissions||[]).includes(p));
const scopes={recruit:'Приём участников',events:'Сборы и голосования',awards:'Награды',gallery:'Модерация фото',finance:'Казна',assets:'Автопарк и склад',docs:'Документы'};
const categoryScope={events:'events',awards:'awards',finance:'finance',fleet:'assets',storage:'assets',documents:'docs'};
const badgeCode=id=>'RC-TLT-'+String(id).padStart(6,'0');
const unread=()=>state?.inbox?.filter(n=>!n.seen).length||0;

const guest=()=>state?.account.role==='guest';
const icon=name=>'<i data-icon="'+name+'" aria-hidden="true"></i>';
const tabNames={events:'Сборы',polls:'Голосования',awards:'Награды',gallery:'Галерея'};
const plural=(n,a,b,c)=>n+' '+(n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?b:c);
const who=a=>a.nickname||a.name;
const nextMeets=()=>state.meets.filter(m=>!m.cancelled&&m.start>Date.now());
const clubTime=(n,opts={})=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Samara',...opts}).format(new Date(n));
const when=n=>clubTime(n,{day:'numeric',month:'long'})+' · '+clubTime(n,{hour:'2-digit',minute:'2-digit'})+' ТЛТ';
const dateISO=n=>new Date(n+14400000).toISOString().slice(0,16);
const meetTitle=m=>m.title;
const mainCTA=(m,cls='primary')=>{
 if(m.cancelled||m.start<=Date.now())return '';
 if(m.joined)return '<button class="'+cls+' positive" data-action="leave:'+m.id+'">'+icon('check')+'Я участвую</button>';
 if(m.going>=m.capacity)return '<span class="full">Все места заняты</span>';
 return '<button class="'+cls+'" data-action="join:'+m.id+'">'+icon('plus')+'Записаться</button>';
};
function hero(m){
 const available=!!m&&!guest();
 const title=available?meetTitle(m):'ROCKSTAR CLUB';
 const tag=available?'Ближайший сбор':'Black Russia · Тольятти';
 return '<article class="drive"><div class="drive-body"><div class="tag">'+icon('flag')+tag+'</div><h1>'+esc(title)+'</h1>'+
 (available?'<div class="meet-info"><span>'+icon('calendar')+esc(when(m.start))+'</span><span>'+icon('pin')+esc(m.place)+'</span></div><div class="hero-buttons">'+mainCTA(m)+'<button class="glass" data-action="meet:'+m.id+'">Подробнее</button></div>':
 '<p>'+(guest()?'Семья на сервере Тольятти':'Новых сборов пока нет')+'</p><div class="hero-buttons">'+(can('events')?'<button class="primary" data-action="meet-new">Назначить сбор</button>':!guest()?'<button class="primary" data-action="family">Состав семьи</button>':'')+'</div>')+'</div>'+
 (available?'<button class="roster" data-action="meet:'+m.id+'">'+icon('people')+m.going+' из '+m.capacity+'</button>':'')+'</article>'
}
function shortcut(sym,title,sub,action){return '<button class="shortcut" data-action="'+action+'"><span class="shortcut-icon">'+icon(sym)+'</span><span><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></span></button>'}
function home(){
 if(guest())return hero(null)+'<div class="guest-inline">'+applicationPanel()+'</div>';
 const meets=nextMeets(),openPoll=state.polls.find(p=>p.status==='open'&&p.myOptionId===null)||state.polls.find(p=>p.status==='open');
 const feed=[...state.honors.map(h=>({...h,category:'honor',detail:h.nickname+(h.reason?' · '+h.reason:'')})),...state.records.filter(x=>['events','awards'].includes(x.category)),...state.photos.filter(p=>!p.hidden).map(p=>({...p,category:'photo',title:p.caption||'Новое фото',detail:p.author}))].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,4);
 return hero(meets[0])+'<div class="quick" aria-label="Быстрые действия">'+
 shortcut('people','Состав',plural(state.memberCount,'участник','участника','участников'),'family')+
 shortcut('calendar','Сборы',plural(meets.length,'встреча','встречи','встреч'),'events')+
 (can('recruit')?shortcut('inbox','Заявки',state.pendingCount?state.pendingCount+' на рассмотрении':'Нет новых','applications'):shortcut('award','Награды','Мои достижения','awards'))+
 shortcut('gallery','Галерея',plural(state.photos.filter(x=>!x.hidden).length,'снимок','снимка','снимков'),'gallery')+'</div>'+
 '<div class="dashboard"><section class="feed"><div class="section-title"><h2>Лента клуба</h2>'+(can('events')?'<button data-action="record:events">'+icon('plus')+'Запись</button>':'')+'</div>'+
 (feed.length?list(feed.map(x=>row(x.category==='photo'?'gallery':x.category==='events'?'flag':'award',x.title.replace(/^Пример: /,'').replace(/^./,z=>z.toUpperCase()),x.detail?.startsWith('Учебная запись')?'':x.detail,esc(date(x.created_at)),x.category==='photo'?'gallery':x.category==='events'?'events':'awards'))):empty('Лента пока пуста','Здесь появятся новости семьи.'))+'</section>'+
 '<section class="vote-panel">'+section('Голосование','Все','polls')+(openPoll?pollCard(openPoll,true):empty('Нет активных голосований','Итоги доступны в разделе «События».'))+'</section></div>'
}
function meetRow(m){
 const finished=m.start<=Date.now(),info=m.cancelled?'Отменён':finished?'Завершён':m.joined?'Участвую':m.going>=m.capacity?'Мест нет':m.going+' / '+m.capacity;
 return '<button class="row row-button schedule" data-action="meet:'+m.id+'"><span class="date-block"><b>'+clubTime(m.start,{day:'2-digit'})+'</b><small>'+clubTime(m.start,{month:'short'}).replace('.','')+'</small></span><span class="row-info"><strong>'+esc(m.title)+'</strong><small>'+esc(clubTime(m.start,{hour:'2-digit',minute:'2-digit'})+' ТЛТ · '+m.place)+'</small></span><span class="status-text">'+esc(info)+'</span></button>'
}
function eventsPage(){
 const next=nextMeets(),previous=state.meets.filter(m=>m.cancelled||m.start<=Date.now()),news=state.records.filter(r=>r.category==='events');
 return (can('events')?'<div class="actions two"><button class="primary" data-action="meet-new">Назначить сбор</button><button class="secondary" data-action="record:events">Запись в ленту</button></div>':'')+
 section('Ближайшие сборы')+(next.length?list(next.map(meetRow)):empty('Нет запланированных сборов','Дата и место появятся после публикации.'))+
 (previous.length?section('Архив сборов')+list(previous.map(meetRow)):'')+(news.length?section('Объявления')+list(news.map(recordRow)):'');
}
function form(id,content,submit,attr=''){
 return '<form class="form" id="'+id+'" '+attr+'>'+content+'<div class="notice error" hidden id="form-error"></div><button class="primary" type="submit">'+esc(submit)+'</button></form>';
}
function meetForm(){
 showDialog('Новый сбор',form('meet-form','<label>Название<input required maxlength="80" name="title" placeholder="Например, вечерний заезд"></label><label>Место в игре<input required maxlength="100" name="place" placeholder="Где встречаемся"></label><label>Дата и время в Тольятти (UTC+4)<input type="datetime-local" required name="start" min="'+dateISO(Date.now()+60000)+'" value="'+dateISO(Date.now()+86400000)+'"></label><label>Количество мест<input type="number" min="1" max="1000" inputmode="numeric" name="capacity" value="10" required></label><label>Подробности<textarea maxlength="700" name="description"></textarea></label>','Опубликовать сбор'))
}
async function meetDetails(id){
 const m=state.meets.find(x=>x.id===id);if(!m)return;
 const active=!m.cancelled&&m.start>Date.now();
 showDialog(m.title,'<p class="meta">'+esc(when(m.start))+'</p><p>'+esc(m.place)+'</p><p class="wrap">'+esc(m.description)+'</p>'+
 '<h3 class="spaced">Записались · '+m.going+' из '+m.capacity+'</h3><div id="roster-list">Загрузка…</div>'+
 (active?'<div class="actions">'+mainCTA(m)+(can('events')?'<button class="secondary" data-action="meet-edit:'+m.id+'">Изменить сбор</button><button class="textbtn warning" data-action="cancel:'+m.id+'">Отменить сбор</button>':'')+'</div>':'<p>'+(m.cancelled?'Сбор отменён':'Сбор завершён')+'</p>'));
 const el=$('#roster-list');try{const d=await request('meet/attendees',{id});el.textContent=d.attendees.map(x=>x.attendee).join(', ')||'Пока никто не записался'}catch(e){el.textContent=e.message}
}
function pollCard(p,compact=false){
 const canVote=p.status==='open'&&p.myOptionId===null;
 const options=p.options.map(o=>{
 const pct=p.total?Math.round(o.votes/p.total*100):0;
 return canVote?'<button class="ballot-choice" data-action="poll-vote:'+p.id+':'+o.id+'"><span class="radio"></span>'+esc(o.label)+'</button>':'<div class="result"><div><b>'+esc(o.label)+(p.myOptionId===o.id?' ✓':'')+'</b><span>'+o.votes+' · '+pct+'%</span></div><progress max="100" value="'+pct+'"></progress></div>'
 }).join('');
 return '<article class="poll-card"><h3>'+esc(p.question.replace(/^Пример: /,'').replace(/^./,x=>x.toUpperCase()))+'</h3>'+(p.detail&&!p.detail.startsWith('Выберите вариант, чтобы проверить')?'<p>'+esc(p.detail)+'</p>':'')+'<div class="poll-options">'+options+'</div><div class="poll-footer">'+icon('ballot')+plural(p.total,'голос','голоса','голосов')+' · '+(p.status==='closed'?'Завершено':canVote?'Один ответ':'Голос учтён')+'</div>'+(!compact&&can('events')&&p.status==='open'?'<button class="textbtn" data-action="poll-close:'+p.id+'">Завершить голосование</button>':'')+'</article>'
}
function activity(){
 if(guest())return heading('События','Доступ откроется после одобрения заявки.')+applicationPanel();
 return heading('События')+'<div class="tabs">'+Object.entries(tabNames).map(([k,v])=>'<button class="'+(k===activityTab?'active':'')+'" data-action="tab:'+k+'">'+v+'</button>').join('')+'</div>'+
 (activityTab==='events'?eventsPage():activityTab==='gallery'?gallery():activityTab==='polls'?polls():awards());
}
function polls(){return (can('events')?'<button class="primary" data-action="poll-create">Создать голосование</button>':'')+(state.polls.length?state.polls.map(p=>pollCard(p)).join(''):empty('Нет голосований','Новые голосования появятся здесь.'))}
function awards(){
 return (can('awards')?'<div class="actions two"><button class="primary" data-action="honor">Наградить игрока</button><button class="secondary" data-action="record:awards">Награда клуба</button></div>':'')+
 section('Личные награды')+(state.honors.length?list(state.honors.map(h=>row('award',h.title,h.nickname+(h.reason?' · '+h.reason:''),esc(date(h.created_at))))):empty('Пока нет наград','Здесь появятся достижения игроков.'))+section('Достижения семьи')+records('awards');
}
function honorForm(id){
 if(!state.members.length)return toast('Сначала добавь участника в состав');
 const options=state.members.map(m=>'<option value="'+m.id+'" '+(m.id===id?'selected':'')+'>'+esc(m.nickname)+'</option>').join('');
 showDialog('Наградить игрока',form('honor-form','<label>Участник<select name="memberId">'+options+'</select></label><label>Награда<input required maxlength="80" name="title"></label><label>За что награждаем<textarea maxlength="250" name="reason"></textarea></label>','Выдать награду'))
}
function memberList(q){
 const matches=state.members.filter(m=>(m.nickname+' '+(m.rankName||'')).toLowerCase().includes(q.trim().toLowerCase()));
 return matches.length?list(matches.map(m=>row(initials(m.nickname),m.nickname,m.rankName||'Без ранга',esc(date(m.created_at)),'member:'+m.id))):empty(q?'Ничего не найдено':'Состав пока пуст','Проверь ник или название ранга.')
}
function family(){
 if(guest())return heading('Семья','Доступ к составу после одобрения заявки.')+applicationPanel();
 return heading('Состав семьи',plural(state.memberCount,'участник','участника','участников'))+((founder()||can('recruit'))?'<div class="actions two">'+(founder()?'<button class="secondary" data-action="ranks">Ранги клуба</button>':'')+(can('recruit')?'<button class="secondary" data-action="applications">Заявки · '+state.pendingCount+'</button>':'')+'</div>':'')+'<input id="member-search" class="search" type="search" placeholder="Найти по нику или рангу" aria-label="Поиск участника"><div id="member-list">'+memberList('')+'</div>'+
 (founder()&&state.suspended.length?section('Доступ приостановлен')+list(state.suspended.map(m=>row(initials(m.nickname),m.nickname,'','Восстановить','enable:'+m.id))):'');
}
function memberCard(id){
 const m=state.members.find(x=>x.id===id);if(!m)return;
 const wins=state.honors.filter(x=>x.memberId===m.id);
 showDialog(m.nickname,'<div class="badge-number">'+esc(badgeCode(m.id))+'</div>'+(m.duty?'<p>'+esc(m.duty)+'</p>':'')+(m.bio?'<p class="wrap">'+esc(m.bio)+'</p>':'')+'<p>'+esc(m.rankName||'Без ранга')+' · В составе с '+esc(date(m.created_at))+'</p>'+(wins.length?section('Награды')+list(wins.map(w=>row('award',w.title,w.reason))):'')+
 (founder()?'<div class="actions"><button class="primary" data-action="rank-member:'+id+'">Назначить ранг</button><button class="secondary" data-action="member-edit:'+id+'">Изменить клубный профиль</button>'+ (m.role!=='founder'?'<button class="secondary" data-action="staff:'+id+'">Полномочия</button>':'')+'<button class="secondary" data-action="honor:'+id+'">Наградить</button>'+(state.account.memberId!==id&&m.role!=='founder'?'<button class="textbtn warning" data-action="disable:'+id+'">Приостановить доступ</button>':'')+'</div>':''))
}

function applicationPanel(){const a=state.application;if(state.account.inactive)return '<div class="panel"><h2>Доступ приостановлен</h2><p>Обратитесь к руководителю семьи для восстановления.</p></div>';if(a?.status==='pending')return '<div class="panel">'+pill('На рассмотрении','gold')+'<h2 style="margin-top:12px">Заявка отправлена</h2><p>Ник: '+esc(a.nickname)+'. Руководитель проверит ваше членство. Ничего больше делать не нужно.</p><button class="secondary" data-action="refresh">Проверить статус</button></div>';
 if(a?.status==='approved')return '<div class="panel"><h2>Заявка одобрена</h2><p>Если доступ не появился, обновите данные или обратитесь к руководителю.</p><button class="secondary" data-action="refresh">Обновить</button></div>';
 return '<div class="panel"><h2>'+(a?.status==='rejected'?'Подать заявку повторно':'Вступить в семью')+'</h2><p>Укажи игровой ник. Руководитель проверит заявку и откроет доступ.</p><button class="primary" data-action="apply">Подать заявку</button></div>'}

function recordRow(r){return row(icons[r.category]||'•',r.title,(r.detail?r.detail+'\n':'')+date(r.created_at),r.category==='finance'?'<strong class="'+(r.amount>0?'pos':'neg')+'">'+esc((r.amount>0?'+':'')+money(r.amount))+'</strong>':'')}

function ranks(){
 const ranks=state.ranks||[];
 return heading('Ранги клуба','Внутренняя иерархия; не влияет на доступ к системе.')+'<button class="primary" data-action="rank-create">Добавить ранг</button>'+section('Список рангов')+(ranks.length?list(ranks.map(r=>row('award',r.name,'Приоритет '+r.position,pill((state.members||[]).filter(m=>m.rankId===r.id).length+' чел.','neutral'),'rank-edit:'+r.id))):empty('Ранги ещё не созданы','Создайте свои названия и назначьте их в составе семьи.','★'))+'<div class="actions"><button class="secondary" data-action="family">Назначить участникам</button></div>'
}
function rankForm(){showDialog('Новый ранг','<p>Ранг отображается в удостоверении и составе. Права доступа от ранга не меняются.</p><form class="form" id="rank-form"><label>Название<input name="name" required maxlength="40" placeholder="Например, Старший участник"></label><label>Приоритет (1 — высший)<input name="position" type="number" min="1" max="1000" step="1" value="10" required></label><div class="notice error" hidden id="form-error"></div><button class="primary" type="submit">Создать</button></form>')}
function memberRankForm(id){const m=state.members.find(x=>x.id===id);if(!m)return;const options=(state.ranks||[]).map(r=>'<option value="'+r.id+'"'+(m.rankId===r.id?' selected':'')+'>'+esc(r.name)+'</option>').join('');showDialog(m.nickname,'<form class="form" id="assign-form" data-id="'+id+'"><label>Ранг клуба<select name="rankId"><option value="">Без ранга</option>'+options+'</select></label><div class="notice error" hidden id="form-error"></div><button class="primary" type="submit">Сохранить ранг</button></form>')}
function pollForm(){showDialog('Создать голосование','<form class="form" id="poll-form"><label>Вопрос<input name="question" required maxlength="120" placeholder="Что решаем?"></label><label>Описание (необязательно)<textarea name="detail" maxlength="400"></textarea></label>'+Array.from({length:6},(_,i)=>'<label>Вариант '+(i+1)+(i>1?' (необязательно)':'')+'<input name="option'+i+'" maxlength="80" '+(i<2?'required':'')+'></label>').join('')+'<div class="notice error" hidden id="form-error"></div><button class="primary" type="submit">Опубликовать</button></form>')}
function records(cat){const arr=state.records.filter(r=>r.category===cat);return arr.length?list(arr.map(recordRow)):empty('Пока нет записей','Новые записи появятся здесь.')}
function profile(){const a=state.account;return heading('Мой профиль','Клубное удостоверение')+'<div class="card-id"><div class="card-head"><img src="/logo.webp" alt=""><div><p class="eyebrow">ROCKSTAR CLUB</p><h2>'+esc(guest()?'Гостевой доступ':'Удостоверение участника')+'</h2></div></div><div class="name">'+esc(a.nickname||a.name)+'</div><div style="margin-top:8px">'+pill(labels[a.role],guest()?'neutral':'gold')+(a.rankName?' '+pill(a.rankName,'neutral'):'')+'</div><div class="card-meta"><div><span>Игровой сервер</span><b>Тольятти</b></div>'+(!guest()&&a.memberId?'<div><span>Номер удостоверения</span><b>'+esc(badgeCode(a.memberId))+'</b></div>':'')+'<div><span>Игровой ник</span><b>'+esc(a.nickname||'Не подтверждён')+'</b></div><div><span>В реестре с</span><b>'+esc(date(a.joinedAt))+'</b></div><div><span>Личность</span><b>'+esc('Telegram подтверждён')+'</b></div></div></div><p class="mini-label">Клубная карточка, не является игровым документом BLACK RUSSIA.</p>'+(guest()?applicationPanel():'')+profileExtras(a)+(!guest()&&a.memberId?section('Мои награды')+(state.honors.filter(h=>h.memberId===a.memberId).length?list(state.honors.filter(h=>h.memberId===a.memberId).map(h=>row('award',h.title,h.reason,esc(date(h.created_at))))):empty('Пока нет наград','Здесь появятся твои достижения.')):'')+section('Уведомления')+list([row('inbox','Входящие',unread()?unread()+' непрочитанных':'История сообщений','','inbox'),row('inbox','Сообщения от бота','Решение по заявке и личные награды',a.alerts?'Отключить':'Включить','alerts')])+section('Доступ')+list([row('check','Telegram','Личность проверена сервером'),row('refresh','Обновить данные','Получить актуальный статус','','refresh')])}
function more(){
 if(moreView==='ranks'&&founder())return ranks();
 if(moreView==='applications'&&can('recruit'))return applications();
 if(moreView==='finance'&&can('finance'))return finance();
 if(moreView==='audit'&&founder())return audit();
 if(['fleet','storage'].includes(moreView)&&can('assets'))return assetsPage(moreView);
 if(moreView==='documents'&&!guest())return documentsPage();
 if(moreView==='inbox')return inboxPage();
 if(moreView==='statistics'&&!guest())return statsPage();
 if(moreView==='connect')return heading('Связь с игрой','Ручной режим · Тольятти')+'<div class="panel"><p>Связь с BLACK RUSSIA запланирована после запуска внутренней системы. Сейчас данные клуба проверяет руководство.</p></div><button class="textbtn" data-action="more">Все разделы</button>';
 const admin=[];
 if(can('recruit'))admin.push(row('inbox','Заявки',state.pendingCount+' ожидает решения','','applications'));
 if(founder())admin.push(row('rank','Ранги клуба','Иерархия и назначения','','ranks'));
 if(can('finance'))admin.push(row('wallet','Финансы','Казна и отчётность','','finance'));
 if(can('assets'))admin.push(row('car','Автопарк','Транспорт и ответственные','','category:fleet'),row('box','Склад','Остатки и движения','','category:storage'));
 if(founder())admin.push(row('history','Журнал действий','История изменений','','audit'),row('download','Резервная копия','Полная копия данных и снимков','','backup'));
 return heading('Ещё','ROCKSTAR CLUB')+(admin.length?section('Управление')+list(admin):'')+section('Клуб')+list([
 row('inbox','Уведомления',unread()?unread()+' непрочитанных':'История сообщений','','inbox'),
 ...(!guest()?[row('page','Документы','Правила и документы клуба','','category:documents'),row('ballot','Статистика','Состав и активность','','statistics'),row('card','Проверить удостоверение','Проверка по номеру','','badge-check'),row('ballot','Голосования','Решения участников','','polls')]:[]),
 row('link','Связь с BLACK RUSSIA','Статус интеграции','','connect'),row('refresh','Обновить данные','Получить актуальные данные','','refresh'),row('info','О приложении','ROCKSTAR CLUB · 4.0 Beta 1','','about')])+themes()
}
function applications(){return heading('Заявки',state.pendingCount+' ожидает решения')+'<button class="textbtn" data-action="more">Все разделы</button>'+(state.applications.length?state.applications.map(a=>'<div class="panel"><h2>'+esc(a.nickname)+'</h2><p>'+esc(a.note||'Комментарий не указан')+'</p><p>'+esc(date(a.created_at))+'</p><div class="actions two"><button class="primary" data-action="decide:'+a.id+':approved">Принять</button><button class="danger" data-action="decide:'+a.id+':rejected">Отклонить</button></div></div>').join(''):empty('Новых заявок нет','Новые заявки от игроков будут отображаться здесь.','◎'))}
function finance(){
 const f=state.finance;
 return heading('Казна','Игровые рубли · ручной учёт')+'<div class="panel treasury"><p>Баланс семьи</p><div class="heading">'+esc(money(f.income-f.expense))+'</div><div class="grid"><div><p>Доходы</p><strong class="pos">'+esc(money(f.income))+'</strong></div><div><p>Расходы</p><strong class="neg">'+esc(money(f.expense))+'</strong></div></div></div>'+
 '<div class="actions two"><button class="primary" data-action="record:finance">Добавить операцию</button><button class="secondary" data-action="finance-export">Отчёт CSV</button></div>'+
 section('По месяцам')+(state.financeMonths.length?list(state.financeMonths.map(m=>row('wallet',m.month,'Доходы '+money(m.income)+' · Расходы '+money(m.expense),esc(money(m.income-m.expense))))):empty('Нет операций',''))+
 section('Последние операции')+(state.records.filter(r=>r.category==='finance').length?list(state.records.filter(r=>r.category==='finance').map(r=>row('wallet',r.title,[r.kind||'Прочее',r.detail,r.reversedBy?'Скорректировано':r.reversalOf?'Коррекция':'',date(r.created_at)].filter(Boolean).join(' · '),'<b class="'+(r.amount>0?'pos':'neg')+'">'+esc(money(r.amount))+'</b>','finance-detail:'+r.id))):empty('Казна пуста','Добавь первую операцию.'))
}
function audit(){const names={announce:'Объявление семье',staff:'Полномочия изменены','owner:enroll':'Оформлено удостоверение основателя','member:edit':'Изменён профиль','rank:edit':'Изменён ранг','asset:add':'Добавлено имущество','asset:move':'Движение имущества','asset:edit':'Изменено имущество','finance:reverse':'Коррекция казны','document:add':'Документ создан','document:edit':'Документ изменён','meet:edit':'Сбор изменён','meet:create':'Назначен сбор','meet:cancel':'Сбор отменён','honor':'Выдана награда','photo:add':'Загружено фото','photo:hide':'Фото скрыто','photo:show':'Фото открыто','application:approved':'Заявка принята','application:rejected':'Заявка отклонена',add:'Участник добавлен',remove:'Доступ отключён',restore:'Доступ восстановлен','rank:create':'Создан ранг','rank:assign':'Изменён ранг','poll:create':'Голосование открыто','poll:close':'Голосование завершено'};return heading('Журнал действий','Последние 100 записей')+'<button class="textbtn" data-action="more">Все разделы</button>'+(state.audit.length?list(state.audit.map(a=>row('history',names[a.action]||(a.action.startsWith('management:')?recordName(a.action.split(':')[1]):a.action),a.detail+'\n'+(a.actorName||'')+' · '+date(a.created_at)))):empty('Журнал пуст','Действия руководства появятся здесь.'))}
function render(){
 if(!state)return;
 releasePhotos();nav.hidden=false;const views={home,family,activity,profile,more};
 main.className=page==='home'?'home':'inner';
 main.innerHTML=(page==='more'&&moreView&&!['finance','applications','audit','connect','documents','storage','fleet'].includes(moreView)?'<button class="textbtn" data-action="back">Все разделы</button>':'')+(views[page]||home)();
 if(page==='activity'&&activityTab==='gallery'&&!guest())loadPhotos();
 drawIcons();backState()
}
function showDialog(title,body){$('#dialog-body').innerHTML='<div class="dialog-top"><h2 id="modal-heading">'+esc(title)+'</h2><button class="close" data-action="dismiss" aria-label="Закрыть">×</button></div>'+body;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;drawIcons(dialog);backState()}
function formApply(){showDialog('Заявка на вступление','<p>Используй точный игровой ник на сервере Тольятти.</p><form class="form" id="apply-form"><label>Игровой ник<input name="nickname" required maxlength="41" pattern="[A-Za-z0-9]{2,20}_[A-Za-z0-9]{2,20}" placeholder="Ivan_Petrov" autocomplete="off"></label><label>О себе (необязательно)<textarea name="note" maxlength="400" placeholder="Почему хочешь вступить?"></textarea></label><div class="notice error" hidden id="form-error"></div><button class="primary" type="submit">Отправить заявку</button></form>')}
function recordForm(cat){showDialog('Новая запись · '+categories[cat],'<form class="form" id="record-form" data-category="'+cat+'"><label>Название<input name="title" required maxlength="120" placeholder="'+(cat==='finance'?'Например, взнос':'Название записи')+'"></label><label>Описание<textarea name="detail" maxlength="1000" placeholder="Дополнительные сведения"></textarea></label>'+(cat==='finance'?'<label>Тип<select name="direction"><option value="1">Доход</option><option value="-1">Расход</option></select></label><label>Сумма в игровых рублях<input name="amount" required type="number" inputmode="numeric" min="1" max="1000000000" step="1" placeholder="10000"></label><label>Категория<select name="kind"><option>Взнос</option><option>Премия</option><option>Транспорт</option><option>Снабжение</option><option>Прочее</option></select></label><label>Участник (если относится)<select name="memberId">'+memberOptions(null,true)+'</select></label>':'')+'<div class="notice error" hidden id="form-error"></div><button class="primary" type="submit">Сохранить</button></form>')}
const photoURLs=new Map();
let galleryGeneration=0;
function releasePhotos(){galleryGeneration++;for(const url of photoURLs.values())URL.revokeObjectURL(url);photoURLs.clear()}
function gallery(){
 return '<button class="primary" data-action="photo-upload">'+icon('plus')+'Добавить фото</button>'+
 (state.photos.length?'<div class="gallery">'+state.photos.map(p=>'<button class="photo" data-action="photo:'+p.id+'"><img alt="'+esc(p.caption||'Снимок клуба')+'" data-photo="'+p.id+'"><span>'+esc((p.hidden?'Скрыто · ':'')+(p.caption||p.author))+'</span></button>').join('')+'</div>':empty('Альбом пуст','Загрузи первый снимок клуба.'))
}
async function loadPhotos(){
 const gen=galleryGeneration;
 const all=[...document.querySelectorAll('img[data-photo]')];
 async function worker(){
  while(gen===galleryGeneration&&all.length){
   const el=all.shift(),id=el.dataset.photo;
   try{const r=await fetch('/api/photo/read',{method:'POST',headers:{'Content-Type':'application/json',['Authorization']:'Bearer '+session},body:JSON.stringify({id}),cache:'no-store',...(typeof AbortSignal!=='undefined'&&AbortSignal.timeout?{signal:AbortSignal.timeout(20000)}:{})});
    if(!r.ok||!r.headers.get('Content-Type')?.startsWith('image/jpeg'))throw Error();
    const blob=await r.blob();if(gen!==galleryGeneration)return;const url=URL.createObjectURL(blob);photoURLs.set(id,url);el.src=url;
   }catch{el.alt='Фото недоступно'}
  }
 }
 await Promise.all([worker(),worker(),worker()])
}
function viewPhoto(id){
 const p=state.photos.find(x=>x.id===id);if(!p)return;
 const url=photoURLs.get(id);if(!url)return toast('Фото ещё не загружено. Попробуй обновить данные.');
 showDialog('Фото клуба','<img class="lightbox" alt="Фото клуба" src="'+esc(url)+'"><h3>'+esc(p.caption)+'</h3><p>'+esc(p.author)+' · '+esc(date(p.created_at))+'</p>'+(can('gallery')?'<div class="actions"><button class="secondary" data-action="visibility:'+id+'">'+(p.hidden?'Показать участникам':'Скрыть от участников')+'</button></div>':''))
}
function uploadForm(){
 showDialog('Добавить фото',form('photo-form','<label>Снимок с устройства<input type="file" name="image" required accept="image/jpeg,image/png,image/webp"></label><label>Подпись<input name="caption" maxlength="120" placeholder="Что на снимке?"></label><small>До 15 МБ. Фото увидят участники семьи.</small>','Загрузить'))
}
async function submitPhoto(f){
 if(requesting)return;
 const submit=f.querySelector('button[type=submit]'),err=f.querySelector('#form-error');
 try{
  submit.disabled=true;submit.textContent='Подготовка фото…';
  const file=f.elements.image.files[0];if(!file||file.size>15*1024*1024||!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error('Выбери JPEG, PNG или WebP до 15 МБ.');
  const url=URL.createObjectURL(file),img=new Image();img.src=url;
  try{await img.decode()}finally{URL.revokeObjectURL(url)}
  const canvas=document.createElement('canvas'),scale=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(scale*img.naturalWidth));canvas.height=Math.max(1,Math.round(scale*img.naturalHeight));
  const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);
  let jpeg;for(const q of [.87,.75,.6,.45]){jpeg=canvas.toDataURL('image/jpeg',q).split(',')[1];if(jpeg&&jpeg.length<=1000000)break}
  if(!jpeg||jpeg.length>1000000)throw Error('Фото слишком большое. Попробуй другой снимок.');
  if(!f.isConnected||!dialog.open)return;
  submit.textContent='Загружаем…';await mutate('photo/upload',{jpeg,caption:f.elements.caption.value},'Фото добавлено')
 }catch(e){err.hidden=false;err.textContent=e.name==='EncodingError'?'Не удалось открыть снимок. Попробуй другой.':e.message}
 finally{submit.disabled=false;submit.textContent='Загрузить'}
}
function changeTheme(theme){
 if(!['amber','ice','mint'].includes(theme))return;
 document.documentElement.dataset.theme=theme;
 try{localStorage.setItem('rockstar-accent',theme)}catch{}
 if(state)render()
}
function themes(){
 return section('Оформление')+'<div class="colors">'+[['amber','Янтарь'],['ice','Лёд'],['mint','Мята']].map(([value,label])=>'<button data-action="theme:'+value+'" class="color-pick '+value+'" aria-pressed="'+(value===(document.documentElement.dataset.theme||'amber'))+'"><i></i>'+label+'</button>').join('')+'</div>'
}
function backState(){const back=tg?.BackButton;if(!back)return;safeTG(()=>{if(dialog.open||page!=='home')back.show();else back.hide()})}
function goBack(){if(dialog.open)dialog.close();else if(page==='more'&&moreView)navigate('more');else navigate('home')}
function newActions(action){
 const [verb,arg]=action.split(':'),id=Number(arg);
 if(verb==='theme'){changeTheme(arg);return mutate('theme',{theme:arg},'Оформление сохранено')}
 if(verb==='events'||verb==='gallery'){activityTab=verb;return navigate('activity')}
 if(verb==='member')return memberCard(id);
 if(verb==='disable'||verb==='enable'){
  const active=verb==='enable',m=(active?state.suspended:state.members).find(x=>x.id===id);if(!m)return;
  return showDialog(active?'Вернуть доступ?':'Приостановить доступ?','<p>'+esc(m.nickname)+(active?' снова увидит разделы семьи.':' потеряет доступ к разделам семьи. Его записи на предстоящие сборы будут отменены.')+'</p><div class="actions"><button class="'+(active?'primary':'danger')+'" data-action="'+verb+'-confirm:'+id+'">Подтвердить</button></div>')
 }
 if(verb==='enable-confirm'||verb==='disable-confirm')return mutate('member/access',{memberId:id,active:verb==='enable-confirm'},'Доступ обновлён');
 if(verb==='meet-new'&&can('events'))return meetForm();
 if(verb==='meet')return meetDetails(arg);
 if(verb==='join')return mutate('meet/join',{id:arg},'Ты в списке участников');
 if(verb==='leave'||verb==='cancel'){
  const m=state.meets.find(x=>x.id===arg);if(!m)return;
  return showDialog(verb==='leave'?'Отменить свою запись?':'Отменить сбор для всех?','<p>'+esc(m.title)+' · '+esc(when(m.start))+'</p><div class="actions"><button class="danger" data-action="'+verb+'-confirm:'+arg+'">'+(verb==='leave'?'Отменить запись':'Отменить сбор')+'</button><button class="secondary" data-action="dismiss">Оставить как есть</button></div>')
 }
 if(verb==='leave-confirm')return mutate('meet/leave',{id:arg},'Запись отменена');
 if(verb==='cancel-confirm'&&can('events'))return mutate('meet/cancel',{id:arg},'Сбор отменён');
 if(verb==='honor'&&can('awards'))return honorForm(id);
 if(verb==='photo-upload')return uploadForm();
 if(verb==='photo')return viewPhoto(arg);
 if(verb==='visibility'&&can('gallery')){const p=state.photos.find(p=>p.id===arg);if(p)return mutate('photo/visibility',{id:arg,hidden:!p.hidden},'Видимость обновлена')}
 if(verb==='back')return goBack()
}
function newForms(e){
 const f=e.target;if(!['meet-form','honor-form','photo-form'].includes(f.id))return;
 e.preventDefault();if(f.id==='photo-form')return submitPhoto(f);
 const d=Object.fromEntries(new FormData(f));
 if(f.id==='honor-form')return mutate('honor',{...d,memberId:Number(d.memberId)},'Награда выдана');
 if(f.id==='meet-form')return mutate('meet/create',{...d,start:Date.parse(d.start+':00+04:00'),capacity:Number(d.capacity)},'Сбор опубликован')
}

function syncState(data){setState(data);if(dialog.open)dialog.close()}
async function mutate(path,body,success){if(requesting)return;requesting=true;const buttons=[...document.querySelectorAll('button:not(:disabled)')];buttons.forEach(b=>b.disabled=true);try{const d=await request(path,body);syncState(d);toast(success);safeTG(()=>tg?.HapticFeedback?.notificationOccurred('success'))}catch(e){if(e.status===401){if(dialog.open)dialog.close();keepSession('');await login();if(state)toast('Вход обновлён. Повтори действие.')}else if(e.status===403||e.status===409){if(dialog.open)dialog.close();try{setState(await request('bootstrap'))}catch{}toast(e.message)}else{const error=$('#form-error');if(error&&dialog.open){error.hidden=false;error.textContent=e.message}else toast(e.message)}}finally{requesting=false;buttons.forEach(b=>b.disabled=false)}}
async function refresh(quiet=false){if(requesting)return;requesting=true;const serial=loginSerial;try{const next=await request('bootstrap');if(serial!==loginSerial)return;const accepted=guest()&&next.account.role==='member';setState(next);if(accepted)toast('Заявка одобрена. Добро пожаловать в семью!');else if(!quiet)toast('Данные обновлены')}catch(e){if(e.status===401){keepSession('');await login()}else toast(e.message)}finally{requesting=false}}
function downloadFile(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)}
async function backup(){
 if(requesting||!founder())return;requesting=true;
 try{
  const d=await request('backup');const images={};let length=0;
  for(const [i,p] of d.tables.rc4_photos.entries()){
   toast('Резервная копия: снимок '+(i+1)+' из '+d.tables.rc4_photos.length);
   const image=await request('backup/image',{id:p.id});length+=image.jpeg.length;if(length>64*1024*1024)throw Error('Альбом слишком велик для одной копии на телефоне. Используй выгрузку базы и R2.');
   images[p.id]=image.jpeg;
  }
  d.images=images;
  downloadFile(JSON.stringify(d),'rockstar-backup-'+new Date().toISOString().slice(0,10)+'.json','application/json');toast('Полная резервная копия скачана')
 }catch(e){toast(e.message)}finally{requesting=false}
}
function toggleAlerts(){
 if(state.account.alerts)return mutate('alerts',{enabled:false},'Уведомления отключены');
 const owner=state.account.id;
 const enable=granted=>{
  if(!state||state.account.id!==owner)return;
  if(!granted)return toast('Уведомления остались выключены');
  return mutate('alerts',{enabled:true},'Уведомления включены')
 };
 try{
  if(tg?.initDataUnsafe?.user?.allows_write_to_pm)return enable(true);
  if(tg?.requestWriteAccess&&tg.isVersionAtLeast?.('6.9'))return tg.requestWriteAccess(enable);
  showDialog('Сообщения от бота','<p>Нажми «Старт» в чате с ботом. Он сможет присылать решение по заявке и сообщать о наградах.</p><div class="actions"><button class="primary" data-action="alerts-enable">Включить уведомления</button></div>')
 }catch{toast('Не удалось получить разрешение Telegram. Попробуй ещё раз.')}
}
function handleAction(a){haptic();if(a==='login')return login();if(a==='close-app'){safeTG(()=>tg?.close());return}if(a==='dismiss')return dialog.close();if(!state)return;if(betaAction(a))return;
 if(['home','family','activity','profile','more'].includes(a))return navigate(a);
 if(['applications','finance','audit','connect','ranks'].includes(a))return navigate('more',a);
 if(['events','gallery','theme','member','disable','enable','disable-confirm','enable-confirm','meet-new','meet','join','leave','cancel','leave-confirm','cancel-confirm','honor','photo-upload','photo','visibility','back'].includes(a.split(':')[0]))return newActions(a);
 if(a==='polls'){activityTab='polls';return navigate('activity')}if(a==='rank-create'&&founder())return rankForm();if(a==='poll-create'&&can('events'))return pollForm();if(a==='refresh')return refresh();if(a==='apply')return formApply();if(a==='awards'){activityTab='awards';return navigate('activity')}
 if(a==='alerts')return toggleAlerts();
 if(a==='alerts-enable')return mutate('alerts',{enabled:true},'Уведомления включены');
 if(a==='backup')return showDialog('Резервная копия','<p>В копию войдут записи, настройки и все снимки. Храни файл конфиденциально. Восстановление возможно в отдельную пустую базу через инструмент из архива.</p><div class="actions"><button class="primary" data-action="backup-confirm">Скачать JSON</button></div>');
 if(a==='backup-confirm'){dialog.close();return backup()}
 if(a==='about')return showDialog('ROCKSTAR CLUB','<p>Версия 4.0 Beta 1. Внутреннее приложение семьи на сервере Тольятти. Не является официальным приложением BLACK RUSSIA.</p><div class="actions"><button class="secondary" data-action="dismiss">Закрыть</button></div>');
 const [verb,arg,decision]=a.split(':');if(verb==='tab'&&Object.hasOwn(tabNames,arg)){activityTab=arg;return render()}
 if(verb==='rank-member'&&founder())return memberRankForm(Number(arg));
 if(verb==='poll-vote'){const p=(state.polls||[]).find(x=>x.id===arg),o=p?.options.find(x=>x.id===Number(decision));if(!p||!o||p.status!=='open'||p.myOptionId!==null)return;return showDialog('Подтвердить голос','<p>'+esc(o.label)+'. После голосования выбор изменить нельзя.</p><div class="actions"><button class="primary" data-action="poll-vote-confirm:'+arg+':'+o.id+'">Проголосовать</button></div>')}
 if(verb==='poll-vote-confirm')return mutate('poll/vote',{pollId:arg,optionId:Number(decision)},'Голос учтён');
 if(verb==='poll-close'&&can('events'))return showDialog('Завершить голосование?','<p>Новые голоса больше не принимаются.</p><div class="actions"><button class="primary" data-action="poll-close-confirm:'+arg+'">Завершить</button></div>');
 if(verb==='poll-close-confirm'&&can('events'))return mutate('poll/close',{pollId:arg},'Голосование завершено');
 if(verb==='record'&&can(categoryScope[arg])&&categories[arg])return recordForm(arg);
 if(verb==='category'&&(['documents'].includes(arg)&&!guest()||can(categoryScope[arg]))&&categories[arg])return navigate('more',arg);
 if(verb==='decide'&&can('recruit')&&['approved','rejected'].includes(decision)){const app=state.applications.find(x=>x.id===Number(arg));if(!app)return;return showDialog(decision==='approved'?'Принять игрока?':'Отклонить заявку?','<p>'+esc(app.nickname)+(decision==='approved'?' получит доступ к составу и мероприятиям. Проверь игровое членство перед принятием.':' сможет подать заявку повторно.')+'</p><div class="actions"><button class="'+(decision==='approved'?'primary':'danger')+'" data-action="confirm:'+arg+':'+decision+'">Подтвердить</button></div>')}
 if(verb==='confirm'&&can('recruit'))return mutate('application/decide',{id:Number(arg),decision},'Решение сохранено')
}
const opt=(v,label,sel)=>'<option value="'+esc(v)+'"'+(String(v)===String(sel)?' selected':'')+'>'+esc(label)+'</option>';
function memberOptions(id,none=false){return (none?opt('','Не назначен',id??''):'')+state.members.map(m=>opt(m.id,m.nickname,id)).join('')}
function profileExtras(a){
 if(guest())return '';
 return (a.memberId?'<div class="actions two"><button class="secondary" data-action="profile-edit">О себе</button><button class="secondary" data-action="card-share">Моё удостоверение</button></div>':founder()?'<button class="primary" data-action="owner-enroll">Оформить удостоверение</button>':'')+
 (a.duty||a.bio?'<div class="panel"><h3>'+esc(a.duty||'О себе')+'</h3><p class="wrap">'+esc(a.bio)+'</p></div>':'')+
 (a.permissions?.length?section('Мои полномочия')+'<div class="chips">'+a.permissions.map(p=>pill(scopes[p],'neutral')).join('')+'</div>':'')
}
function statsPage(){
 const groups=state.ranks.map(r=>({name:r.name,n:state.members.filter(m=>m.rankId===r.id).length}));groups.push({name:'Без ранга',n:state.members.filter(m=>!m.rankId).length});
 return heading('Статистика','По данным реестра ROCKSTAR CLUB')+'<div class="grid stats-grid">'+[['Состав',state.memberCount],['Предстоящие сборы',nextMeets().length],['Открытые голосования',state.polls.filter(p=>p.status==='open').length],['Личные награды в ленте',state.honors.length]].map(([k,v])=>'<div class="panel"><p>'+esc(k)+'</p><b class="metric">'+v+'</b></div>').join('')+'</div>'+section('Состав по рангам')+'<div class="panel">'+groups.map(g=>'<div class="stat-track"><div><b>'+esc(g.name)+'</b><span>'+g.n+'</span></div><progress max="'+Math.max(1,state.memberCount)+'" value="'+g.n+'"></progress></div>').join('')+'</div>'
}
function inboxPage(){return heading('Уведомления',unread()?unread()+' непрочитанных':'Все прочитаны')+(can('events')?'<button class="primary" data-action="announce">Объявление семье</button>':'')+(unread()?'<button class="secondary" data-action="inbox-read">Прочитать все</button>':'')+section('История')+(state.inbox.length?list(state.inbox.map(n=>row('inbox',n.message,date(n.created_at),n.seen?'':pill('Новое','gold')))):empty('Нет сообщений','Здесь появятся решения по заявкам, награды и отмены сборов.'))}
function documentsPage(){return heading('Документы','Правила и внутренние документы')+(can('docs')?'<button class="primary" data-action="document-new">Добавить документ</button>':'')+section('Документы')+(state.documents.length?list(state.documents.map(d=>row('page',d.title,(d.archived?'Архив · ':'')+(d.visibility==='club'?'Для семьи':'Для руководства'),esc(date(d.updated_at)),'document:'+d.id))):empty('Пока нет документов',''))+(can('docs')&&state.records.some(r=>r.category==='documents')?section('Записи прошлых версий')+records('documents'):'')}
const assetStatus={available:'Доступен',assigned:'Закреплён',repair:'Ремонт',archived:'Архив'};
function assetsPage(kind){
 const arr=state.assets.filter(a=>a.kind===kind);
 return heading(kind==='fleet'?'Автопарк':'Склад','Ручная ведомость имущества')+'<div class="panel"><p>'+ (kind==='fleet'?'Транспортных средств':'Единиц на складе')+'</p><b class="metric">'+arr.filter(a=>a.status!=='archived').reduce((n,a)=>n+a.quantity,0)+'</b></div><button class="primary spaced" data-action="asset-new:'+kind+'">Добавить '+(kind==='fleet'?'машину':'позицию')+'</button>'+section('Реестр')+(arr.length?list(arr.map(a=>row(kind==='fleet'?'car':'box',a.name,[a.tag,a.keeper||a.location,assetStatus[a.status]].filter(Boolean).join(' · '),kind==='storage'?String(a.quantity):'','asset:'+a.id))):empty('Пока пусто','Добавь имущество семьи.'))+(kind==='storage'?section('Последние движения')+ (state.moves.length?list(state.moves.filter(m=>arr.some(a=>a.id===m.asset_id)).map(m=>row('history',m.name,m.reason+' · '+date(m.created_at),esc((m.delta>0?'+':'')+m.delta)))):empty('Движений нет','')):'')+(state.records.some(r=>r.category===kind)?section('Записи прошлых версий')+records(kind):'')
}
function assetForm(a,kind){const v=a||{kind,quantity:kind==='fleet'?1:0,status:'available',name:'',tag:'',location:'',notes:''};
 showDialog(a?'Изменить имущество':'Новое имущество',form('beta-asset','<label>Название<input name="name" required maxlength="100" value="'+esc(v.name)+'"></label><label>Номер / метка<input name="tag" maxlength="40" value="'+esc(v.tag)+'"></label><label>Количество<input name="quantity" type="number" min="0" max="1000000000" required value="'+v.quantity+'" '+(a||kind==='fleet'?'readonly':'')+'></label><label>Место хранения<input name="location" maxlength="100" value="'+esc(v.location)+'"></label><label>Статус<select name="status">'+Object.entries(assetStatus).map(([k,x])=>opt(k,x,v.status)).join('')+'</select></label><label>Ответственный (для статуса «Закреплён»)<select name="custodian">'+memberOptions(v.custodian,true)+'</select></label><label>Комментарий<textarea name="notes" maxlength="250">'+esc(v.notes)+'</textarea></label>','Сохранить','data-id="'+(a?.id||'')+'" data-kind="'+kind+'" data-revision="'+(a?.revision||1)+'"'))
}
function docForm(d){const v=d||{title:'',content:'',visibility:'club',archived:0};showDialog(d?'Изменить документ':'Новый документ',form('beta-doc','<label>Название<input required maxlength="100" name="title" value="'+esc(v.title)+'"></label><label>Текст<textarea required maxlength="4000" rows="8" name="content">'+esc(v.content)+'</textarea></label><label>Видимость<select name="visibility">'+opt('club','Вся семья',v.visibility)+opt('staff','Руководство',v.visibility)+'</select></label><label>Статус<select name="archived">'+opt('0','Опубликован',String(v.archived))+opt('1','Архив',String(v.archived))+'</select></label>','Сохранить','data-id="'+(d?.id||'')+'" data-revision="'+(d?.revision||1)+'"'))}
function betaAction(action){
 const [verb,arg]=action.split(':'),id=Number(arg),a=state.account,m=state.members?.find(x=>x.id===id);
 if(verb==='announce'&&can('events')){showDialog('Объявление семье',form('beta-announce','<label>Текст<textarea name="message" maxlength="500" required></textarea></label><p>Появится во входящих всех действующих участников.</p>','Опубликовать'));return true}
 if(verb==='meet-edit'&&can('events')){
  const event=state.meets.find(x=>x.id===arg);if(event)showDialog('Изменить сбор',form('beta-meet','<label>Название<input required maxlength="80" name="title" value="'+esc(event.title)+'"></label><label>Место<input required maxlength="100" name="place" value="'+esc(event.place)+'"></label><label>Дата и время (Тольятти)<input required type="datetime-local" name="start" value="'+dateISO(event.start)+'"></label><label>Мест (не меньше '+event.going+')<input required type="number" name="capacity" min="'+Math.max(1,event.going)+'" max="1000" value="'+event.capacity+'"></label><label>Подробности<textarea name="description" maxlength="700">'+esc(event.description)+'</textarea></label>','Сохранить','data-event="'+event.id+'" data-token="'+(event.changeToken||'')+'"'));return true
 }
 if(verb==='inbox'){navigate('more','inbox');return true}
 if(verb==='inbox-read'){mutate('inbox/read',{through:Math.max(0,...state.inbox.map(n=>n.id))},'Прочитано');return true}
 if(verb==='statistics'&&!guest()){navigate('more','statistics');return true}
 if(verb==='profile-edit'&&!guest()){showDialog('О себе',form('beta-profile','<label>Описание<textarea maxlength="250" name="bio">'+esc(a.bio||'')+'</textarea></label>','Сохранить'));return true}
 if(verb==='owner-enroll'&&founder()){showDialog('Удостоверение основателя',form('beta-owner','<label>Игровой ник<input required name="nickname" maxlength="41" placeholder="Ivan_Petrov"></label>','Оформить'));return true}
 if(verb==='card-share'&&a.memberId&&!guest()){showDialog('Моё удостоверение','<div class="badge-number">'+esc(badgeCode(a.memberId))+'</div><h2>'+esc(a.nickname)+'</h2><p>Тольятти · '+esc(a.rankName||labels[a.role])+'</p><p>Участник может сверить номер через «Ещё». Статус записи проверяется на сервере. Номер сам по себе не подтверждает личность предъявителя.</p><button class="secondary" data-action="copy-badge">Копировать номер</button>');return true}
 if(verb==='copy-badge'){try{navigator.clipboard.writeText(badgeCode(a.memberId)).then(()=>toast('Номер скопирован')).catch(()=>toast('Выдели номер на экране'))}catch{toast('Выдели номер на экране')}return true}
 if(verb==='badge-check'&&!guest()){showDialog('Проверить удостоверение',form('beta-check','<label>Клубный номер<input required maxlength="40" name="code" placeholder="RC-TLT-000001"></label>','Проверить'));return true}
 if(verb==='staff'&&founder()&&m){const cur=(state.staff.find(x=>x.memberId===id)?.permissions||'').split(',');showDialog('Полномочия · '+m.nickname,form('beta-staff','<p>Полномочия назначаются отдельно от ранга. Основатель сохраняет доступ к резервным копиям и составу.</p>'+Object.entries(scopes).map(([k,v])=>'<label class="check-line"><input type="checkbox" name="permissions" value="'+k+'" '+(cur.includes(k)?'checked':'')+'>'+esc(v)+'</label>').join(''),'Сохранить','data-id="'+id+'"'));return true}
 if(verb==='member-edit'&&founder()&&m){showDialog('Клубный профиль',form('beta-member','<label>Ник<input required maxlength="41" name="nickname" value="'+esc(m.nickname)+'"></label><label>Должность<input maxlength="60" name="duty" value="'+esc(m.duty)+'"></label>','Сохранить','data-id="'+id+'"'));return true}
 if(verb==='rank-edit'&&founder()){const r=state.ranks.find(x=>x.id===id);if(r)showDialog('Изменить ранг',form('beta-rank','<label>Название<input required maxlength="40" name="name" value="'+esc(r.name)+'"></label><label>Приоритет<input required type="number" name="position" min="1" max="1000" value="'+r.position+'"></label>','Сохранить','data-id="'+id+'"'));return true}
 if(verb==='asset-new'&&can('assets')){assetForm(null,arg);return true}
 if(verb==='asset'&&can('assets')){const v=state.assets.find(x=>x.id===id);if(v)showDialog(v.name,'<div class="badge-number">'+esc(v.tag||assetStatus[v.status])+'</div><p>'+esc(v.location||'Место не указано')+'</p><p>'+esc(v.keeper||'Свободно')+'</p><p class="wrap">'+esc(v.notes)+'</p><div class="actions"><button class="primary" data-action="asset-edit:'+id+'">Редактировать</button>'+(v.kind==='storage'&&v.status!=='archived'?'<button class="secondary" data-action="asset-move:'+id+'">Приход / расход</button>':'')+'</div>');return true}
 if(verb==='asset-edit'&&can('assets')){const v=state.assets.find(x=>x.id===id);if(v)assetForm(v,v.kind);return true}
 if(verb==='asset-move'&&can('assets')){const v=state.assets.find(x=>x.id===id);if(v)showDialog('Движение · '+v.name,form('beta-move','<p>Остаток: '+v.quantity+'</p><label>Тип<select name="direction">'+opt('1','Приход')+opt('-1','Расход')+'</select></label><label>Количество<input required type="number" min="1" max="1000000000" name="quantity"></label><label>Причина<input required maxlength="150" name="reason"></label>','Провести','data-id="'+id+'" data-revision="'+v.revision+'"'));return true}
 if(verb==='document-new'&&can('docs')){docForm();return true}
 if(verb==='document'&&!guest()){const d=state.documents.find(x=>x.id===id);if(d)showDialog(d.title,'<p class="wrap doc-body">'+esc(d.content)+'</p><p>'+esc(date(d.updated_at))+'</p>'+(can('docs')?'<button class="secondary" data-action="document-edit:'+id+'">Редактировать</button>':''));return true}
 if(verb==='document-edit'&&can('docs')){const d=state.documents.find(x=>x.id===id);if(d)docForm(d);return true}
 if(verb==='finance-detail'&&can('finance')){const f=state.records.find(r=>r.id===id&&r.category==='finance');if(f)showDialog(f.title,'<div class="badge-number">'+esc(money(f.amount))+'</div><p>'+esc(f.detail)+'</p><p>'+esc(f.kind||'Прочее')+'</p>'+(f.memberId?'<p>'+esc(state.members.find(m=>m.id===f.memberId)?.nickname||'Участник '+f.memberId)+'</p>':'')+(!f.reversalOf&&!f.reversedBy?form('beta-reverse','<p>Проводка останется в журнале. Создастся компенсирующая операция.</p><label>Причина<input required maxlength="150" name="reason"></label>','Провести коррекцию','data-id="'+id+'"'):'<p>Связана с корректирующей операцией.</p>'));return true}
 if(verb==='finance-export'&&can('finance')){const quote=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const lines=[['Месяц','Доходы','Расходы','Баланс'],...state.financeMonths.map(m=>[m.month,m.income,m.expense,m.income-m.expense])];downloadFile('\ufeff'+lines.map(r=>r.map(quote).join(';')).join('\r\n'),'rockstar-finance.csv','text/csv;charset=utf-8');return true}
 return false
}
document.addEventListener('submit',async e=>{
 const f=e.target;if(!f.id?.startsWith('beta-'))return;e.preventDefault();
 const data=new FormData(f),d=Object.fromEntries(data),id=Number(f.dataset.id),revision=Number(f.dataset.revision);
 if(f.id==='beta-check'){try{const r=await request('card/check',{code:d.code});showDialog('Проверка удостоверения',r.valid?'<div class="badge-number">'+esc(badgeCode(r.card.id))+'</div><h3>'+esc(r.card.nickname)+'</h3><p>'+esc(r.card.rankName||'Без ранга')+'</p><p class="pos">Запись участника активна</p>':'<p class="neg">Активная запись не найдена.</p>')}catch(err){const el=f.querySelector('#form-error');el.hidden=false;el.textContent=err.message}return}
 const routes={
 'beta-announce':['announce',d],'beta-meet':['meet/edit',{...d,id:f.dataset.event,changeToken:f.dataset.token||null,start:Date.parse(d.start+':00+04:00'),capacity:Number(d.capacity)}],'beta-profile':['profile/edit',d],'beta-owner':['owner/enroll',d],'beta-member':['member/edit',{...d,memberId:id}],'beta-staff':['staff',{memberId:id,permissions:data.getAll('permissions')}],'beta-rank':['rank/edit',{...d,id,position:Number(d.position)}],
 'beta-doc':['document/save',{...d,id:id||null,revision,archived:d.archived==='1'}],
 'beta-asset':['asset/save',{...d,id:id||null,kind:f.dataset.kind,revision,quantity:Number(d.quantity),custodian:d.custodian?Number(d.custodian):null}],
 'beta-move':['asset/move',{id,revision,delta:Number(d.quantity)*Number(d.direction),reason:d.reason}],
 'beta-reverse':['finance/reverse',{id,reason:d.reason}]
 };
 if(routes[f.id])mutate(...routes[f.id],'Изменения сохранены')
});

document.addEventListener('click',e=>{const button=e.target.closest('[data-action],[data-page]');if(!button||button.disabled)return;if(button.dataset.page){haptic();navigate(button.dataset.page)}else handleAction(button.dataset.action)});
$('#avatar').addEventListener('click',()=>navigate('profile'));
document.addEventListener('input',e=>{if(e.target.id==='member-search'){$('#member-list').innerHTML=memberList(e.target.value);drawIcons($('#member-list'))}});
document.addEventListener('submit',e=>{const f=e.target;if(!['apply-form','record-form','rank-form','assign-form','poll-form'].includes(f.id))return;e.preventDefault();const data=Object.fromEntries(new FormData(f));if(f.id==='apply-form')mutate('apply',{nickname:data.nickname,note:data.note},'Заявка отправлена');else if(f.id==='rank-form')mutate('rank/create',{name:data.name,position:Number(data.position)},'Ранг создан');else if(f.id==='assign-form')mutate('rank/assign',{memberId:Number(f.dataset.id),rankId:data.rankId?Number(data.rankId):null},'Ранг назначен');else if(f.id==='poll-form')mutate('poll/create',{question:data.question,detail:data.detail,options:Array.from({length:6},(_,i)=>data['option'+i]).filter(x=>x.trim())},'Голосование открыто');else{const cat=f.dataset.category;mutate('record',{category:cat,title:data.title,detail:data.detail,amount:cat==='finance'?Number(data.direction)*Number(data.amount):0,kind:data.kind||'Прочее',memberId:data.memberId?Number(data.memberId):null},'Запись сохранена')}});

document.addEventListener('submit',newForms);
let hiddenSince=0;
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){hiddenSince=Date.now();return}
 if(hiddenSince&&Date.now()-hiddenSince>5000&&state&&!dialog.open&&!requesting&&!(page==='family'&&$('#member-search')?.value))refresh(true);
 hiddenSince=0
});
dialog.addEventListener('close',backState);
safeTG(()=>tg?.BackButton?.onClick(goBack));
try{changeTheme(localStorage.getItem('rockstar-accent')||'amber')}catch{}
drawIcons();
login();
