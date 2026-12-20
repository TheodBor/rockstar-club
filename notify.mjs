export function validNotice(text){return typeof text==='string'&&text.trim().length>0&&text.length<=1000;}
export async function sendNotice(token,chat,text,fetcher=fetch){
 if(!token||!/^\-?\d{1,20}$/.test(chat||'')||!validNotice(text))throw Error('Invalid notification configuration');
 const r=await fetcher(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text:'ROCKSTAR CLUB • '+text.trim()}),signal:AbortSignal.timeout(8000)});
 if(!r.ok||!(await r.json()).ok)throw Error('Telegram rejected notification');
}
