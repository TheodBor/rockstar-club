import {createHmac} from 'node:crypto';
// Deliberately fake local test key; not a Telegram token.
export const TEST_TOKEN='1111111111:LOCAL_TEST_TOKEN_NOT_A_REAL_SECRET';
export const TEST_SECRET='local-test-session-secret-0123456789-abcdefgh';
export function initData(id,name='Test User',date=Math.floor(Date.now()/1000),extras={}){
 const fields={auth_date:String(date),query_id:'test-query',user:JSON.stringify({id,first_name:name}),...extras};
 const check=Object.entries(fields).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const secret=createHmac('sha256','WebAppData').update(TEST_TOKEN).digest();
 return new URLSearchParams({...fields,hash:createHmac('sha256',secret).update(check).digest('hex')}).toString();
}
