export function parseServer(data){
 if(!Array.isArray(data))throw Error('Unknown format');
 const matches=data.filter(x=>x&&[x.name,x.firstname].some(n=>typeof n==='string'&&/^(TOLYATTI|ТОЛЬЯТТИ)$/iu.test(n.trim())));
 if(matches.length!==1)throw Error('Server missing or ambiguous');
 const x=matches[0]; const num=v=>typeof v==='number'||(typeof v==='string'&&/^\d+$/.test(v))?Number(v):NaN;
 const online=num(x.online),capacity=num(x.maxonline);
 if(!Number.isSafeInteger(online)||online<0||online>100000)throw Error('Invalid online');
 return {server:'TOLYATTI',online,capacity:Number.isSafeInteger(capacity)&&capacity>=online&&capacity>0&&capacity<=100000?capacity:null};
}
export async function getServer(fetcher=fetch){
 const source='https://api.blackrussia.online/servers.json';
 const r=await fetcher(source,{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Accept:'application/json'}});
 if(!r.ok)throw Error('Upstream unavailable');
 const raw=await r.text();if(raw.length>1000000)throw Error('Response too large');
 return {...parseServer(JSON.parse(raw)),source,fetchedAt:new Date().toISOString(),verifiedSource:false};
}
