export async function exportDatabase(db){
 const tables=['members','management','member_log'];
 const results=await db.batch(tables.map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY id LIMIT 10001')));
 if(results.some(r=>r.results.length>10000))throw Error('Export limit');
 return {version:1,createdAt:new Date().toISOString(),tables:Object.fromEntries(tables.map((t,i)=>[t,results[i].results]))};
}
