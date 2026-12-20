// Rebuild a fresh database from a complete, private Beta backup. No network or edits to existing databases.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,existsSync,statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const schema=readFileSync(new URL('../src/schema.sql',import.meta.url),'utf8');
const tables=['members','management','member_log','rc4_applications','rc4_ranks','rc4_member_ranks','rc4_polls','rc4_poll_options','rc4_poll_votes','rc4_meets','rc4_signups','rc4_honors','rc4_photos','rc4_alerts','rc4_staff','rc4_profiles','rc4_assets','rc4_asset_moves','rc4_finance_meta','rc4_reversals','rc4_documents','rc4_notices','rc4_theme'];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const quote=x=>x===null?'NULL':typeof x==='number'?String(x):"'"+x.replaceAll("'","''")+"'";
function bad(message){throw Error(message)}
export function reconstruct(data,sqlPath,dbPath){
 if(existsSync(sqlPath)||existsSync(dbPath)||resolve(sqlPath)===resolve(dbPath))bad('Choose two new output paths. Existing files are never replaced.');
 if(data?.format!=='rockstar-backup-v1'||!isObject(data.tables)||!isObject(data.images))bad('Expected complete Beta backup including images.');
 if(Object.keys(data.tables).length!==tables.length||tables.some(t=>!Array.isArray(data.tables[t])))bad('Wrong table list.');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(schema);
  db.exec('PRAGMA foreign_keys=ON; BEGIN;');
  const sql=[schema];
  for(const tbl of tables){
   const columns=db.prepare('PRAGMA table_info('+tbl+')').all();
   const names=columns.map(c=>c.name);
   const insert='INSERT INTO '+tbl+'('+names.join(',')+') VALUES('+names.map(()=>'?').join(',')+')';
   const stmt=db.prepare(insert);
   if(data.tables[tbl].length>10000)bad('Too many rows in '+tbl);
   for(const row of data.tables[tbl]){
    if(!isObject(row)||Object.keys(row).length!==names.length||names.some(n=>!Object.hasOwn(row,n)))bad('Unexpected fields in '+tbl);
    const values=columns.map(c=>{
     const x=row[c.name];if(x===null&&!c.notnull&&!c.pk)return null;
     if(c.type==='INTEGER'&&Number.isSafeInteger(x))return x;
     if(c.type==='TEXT'&&typeof x==='string'&&x.length<=16000&&!x.includes('\0'))return x;
     bad('Invalid data in '+tbl+'.'+c.name)
    });
    stmt.run(...values);
    sql.push('INSERT INTO '+tbl+'('+names.join(',')+') VALUES('+values.map(quote).join(',')+');');
   }
  }
  const ids=data.tables.rc4_photos.map(p=>p.id);
  if(ids.length!==Object.keys(data.images).length)bad('Missing or extra photographs');
  let size=0;
  for(const id of ids){
   const encoded=data.images[id];
   if(!uuid.test(id)||typeof encoded!=='string'||encoded.length>1000000||!/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(encoded))bad('Invalid photograph '+id);
   const jpeg=Buffer.from(encoded,'base64');if(jpeg.length<100||jpeg.at(-2)!==255||jpeg.at(-1)!==217||jpeg.toString('base64')!==encoded)bad('Corrupt JPEG');
   if((size+=jpeg.length)>48*1024*1024)bad('Backup too large for portable restore');
   db.prepare('INSERT INTO rc4_photo_data(id,jpeg) VALUES(?,?)').run(id,jpeg);
   sql.push("INSERT INTO rc4_photo_data(id,jpeg) VALUES("+quote(id)+",X'');");
   for(let i=0;i<jpeg.length;i+=32000)sql.push("UPDATE rc4_photo_data SET jpeg=CAST(jpeg || X'"+jpeg.subarray(i,i+32000).toString('hex')+"' AS BLOB) WHERE id="+quote(id)+";");
  }
  if(db.prepare('PRAGMA foreign_key_check').all().length)bad('Broken relationships');
  db.exec('COMMIT;');
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')bad('Database integrity check failed');
  // SQL only adds rows. Existing D1 targets are not accepted by this tool and no network call is made.
  writeFileSync(sqlPath,sql.join('\n')+'\n',{flag:'wx',mode:0o600});
  db.prepare('VACUUM INTO ?').run(dbPath);
  return {tables:tables.length,photos:ids.length,bytes:size,rows:tables.reduce((n,t)=>n+data.tables[t].length,0)};
 }finally{db.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  const [backup,prefix]=process.argv.slice(2);
  if(!backup||!prefix)bad('Usage: node tools/restore.mjs backup.json restored-club');
  if(statSync(backup).size>90*1024*1024)bad('Backup exceeds local import limit');
  const result=reconstruct(JSON.parse(readFileSync(backup,'utf8')),prefix+'.sql',prefix+'.sqlite');
  console.log('Validated new database:',result,'\nUse the SQL only with a newly created empty D1. No deployment has been changed.');
 }catch(e){console.error('Restore stopped:',e.message);process.exitCode=1}
}
