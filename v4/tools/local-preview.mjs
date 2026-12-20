// Local-only demonstration using fake Telegram signatures and an in-memory SQLite database.
import {createServer} from 'node:http';
import worker,{api} from '../dist/worker.mjs';
import {database} from '../tests/d1.mjs';
import {initData,TEST_TOKEN,TEST_SECRET} from '../tests/auth-fixture.mjs';
const DB=database();
DB.sql.exec("INSERT INTO members(nickname,telegram_id) VALUES('Demo_Member','101')");
const env={DB,BOT_TOKEN:TEST_TOKEN,SESSION_SECRET:TEST_SECRET,OWNER_TELEGRAM_ID:'100'};
const personas={founder:[100,'Тестовый основатель'],guest:[102,'Тестовый гость'],member:[101,'Тестовый участник']};
const port=Number(process.env.PORT||8787);
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname==='/local-telegram.js'){
   const persona=Object.hasOwn(personas,url.searchParams.get('persona'))?url.searchParams.get('persona'):'founder';
   const [id,name]=personas[persona];
   const js='try{if(sessionStorage.getItem("rc4-local-persona")!=='+JSON.stringify(persona)+'){sessionStorage.removeItem("rockstar.rc4.session");sessionStorage.setItem("rc4-local-persona",'+JSON.stringify(persona)+')}}catch{};window.Telegram={WebApp:{initDataUnsafe:{user:{id:'+id+'}},initData:'+JSON.stringify(initData(id,name))+',ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){}}};';
   res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return res.end(js)
  }
  const opts={method:req.method,headers:req.headers};
  if(!['GET','HEAD'].includes(req.method)){opts.body=req;opts.duplex='half'}
  const request=new Request(url,opts);
  const response=url.pathname.startsWith('/api/')
    ?await api(request,env,undefined,async()=>new Response('{"ok":true}'))
    :await worker.fetch(request,env);
  if(url.pathname==='/'&&req.method==='GET'){
   const persona=Object.hasOwn(personas,url.searchParams.get('persona'))?url.searchParams.get('persona'):'founder';
   let html=await response.text();
   html=html.replace('https://telegram.org/js/telegram-web-app.js','/local-telegram.js?persona='+persona).replace('<main id="main"','<div style="background:#513b20;color:#ffd69c;padding:7px 14px;text-align:center;font-size:12px">ЛОКАЛЬНЫЙ ТЕСТ · вымышленные аккаунты</div><main id="main"');
   res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(html);
  }
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Preview error')}
});
server.listen(port,'127.0.0.1',()=>console.log('Local preview: http://127.0.0.1:'+port+'/?persona=founder (guest/member available)'));
