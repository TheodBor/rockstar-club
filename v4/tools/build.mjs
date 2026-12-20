import {readFile,writeFile,mkdir} from 'node:fs/promises';
const root=new URL('../',import.meta.url),file=p=>readFile(new URL(p,root),'utf8');
const api=await file('src/api.mjs'),bot=await file('src/bot.mjs');
const assets={};
for(const [path,name,type] of [['/','index.html','text/html; charset=utf-8'],['/style.css','style.css','text/css; charset=utf-8'],['/app.js','app.js','text/javascript; charset=utf-8'],['/logo.webp','logo.webp','image/webp'],['/drive.webp','drive.webp','image/webp'],['/icons.js','icons.js','text/javascript; charset=utf-8']]){
 const bytes=await readFile(new URL('public/'+name,root));
 assets[path]={type,body:type.startsWith('image/')?bytes.toString('base64'):bytes.toString('utf8'),binary:type.startsWith('image/')};
}
const routing=`
const ASSETS=${JSON.stringify(assets)};
const CSP="default-src 'none'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; form-action 'self'; object-src 'none'";
export default {async fetch(req,env,ctx){
 const path=new URL(req.url).pathname;
 if(path==='/telegram/webhook')return handleBotWebhook(req,env);
 if(path.startsWith('/api/'))return api(req,env,ctx);
 if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405});
 const asset=ASSETS[path];if(!Object.hasOwn(ASSETS,path))return new Response('Not found',{status:404});
 return new Response(req.method==='HEAD'?null:asset.binary?Uint8Array.from(atob(asset.body),c=>c.charCodeAt(0)):asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':CSP,'Referrer-Policy':'no-referrer'}});
}};
`;
await mkdir(new URL('dist/',root),{recursive:true});
await writeFile(new URL('dist/worker.mjs',root),api+'\n'+bot+'\n'+routing);
console.log('Built dist/worker.mjs');
