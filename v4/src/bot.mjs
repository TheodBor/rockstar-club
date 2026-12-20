// Telegram accepts a Bot API method as the authenticated webhook response.
async function handleBotWebhook(req,env){
 if(req.method!=='POST')return new Response(null,{status:405});
 const expected=env.WEBHOOK_SECRET||'',actual=req.headers.get('X-Telegram-Bot-Api-Secret-Token')||'';
 if(!/^[a-f0-9]{64}$/.test(expected))return new Response(null,{status:503});
 let difference=actual.length^expected.length;
 for(let i=0;i<expected.length;i++)difference|=expected.charCodeAt(i)^(actual.charCodeAt(i)||0);
 if(difference!==0)return new Response(null,{status:403});
 let update;
 try{update=await readBody(req,100000)}catch{return new Response(null,{status:400})}
 const m=update.message;
 if(m?.chat?.type!=='private'||!Number.isSafeInteger(m.chat.id)||m.chat.id<=0||m.from?.id!==m.chat.id||m.from?.is_bot===true||typeof m.text!=='string')return new Response(null,{status:200});
 if(!/^\/(?:start|help)(?:\s|$)/.test(m.text))return new Response(null,{status:200});
 return reply({method:'sendMessage',chat_id:m.chat.id,text:'ROCKSTAR CLUB · Тольятти\n\nОткрой клуб, чтобы посмотреть профиль, новости, сборы и заявки. Вход через Telegram.',reply_markup:{inline_keyboard:[[{text:'Открыть ROCKSTAR CLUB',web_app:{url:new URL('/',req.url).href}}]]}});
}
