import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {api} from '../src/api.mjs';
import {database} from './d1.mjs';
import {initData,TEST_TOKEN,TEST_SECRET} from './auth-fixture.mjs';
import {reconstruct} from '../tools/restore.mjs';
test('complete backup includes photo bytes and reconstructs both SQLite and portable D1 SQL, without overwriting',async()=>{
 const DB=database(),env={DB,BOT_TOKEN:TEST_TOKEN,SESSION_SECRET:TEST_SECRET,OWNER_TELEGRAM_ID:'100'};
 let session='';
 const ask=async(path,body={})=>{const r=await api(new Request('https://club.test/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session},body:JSON.stringify(body)}),env);assert.equal(r.status,200,path);return r.json()};
 session=(await ask('auth',{initData:initData(100)})).session;
 await ask('owner/enroll',{nickname:'Club_Owner'});await ask('record',{category:'finance',title:"Взнос 'тест'",amount:345});
 const file=readFileSync(new URL('./pixel.jpg',import.meta.url));
 const photo=(await ask('photo/upload',{jpeg:file.toString('base64'),caption:'Архив'})).photos[0];
 const backup=await ask('backup');backup.images={[photo.id]:(await ask('backup/image',{id:photo.id})).jpeg};
 const dir=mkdtempSync(join(tmpdir(),'rc4-restore-')),sql=join(dir,'club.sql'),sqlite=join(dir,'club.sqlite');
 try{
  const result=reconstruct(backup,sql,sqlite);
  assert.equal(result.photos,1);
  for(const db of [new DatabaseSync(sqlite),new DatabaseSync(':memory:')]){
   if(!db.prepare("SELECT name FROM sqlite_master WHERE name='members'").get())db.exec(readFileSync(sql,'utf8'));
   assert.deepEqual(Buffer.from(db.prepare('SELECT jpeg FROM rc4_photo_data').get().jpeg),file);
   assert.equal(db.prepare('SELECT nickname FROM members').get().nickname,'Club_Owner');
   assert.equal(db.prepare('SELECT amount FROM management').get().amount,345);db.close()
  }
  assert.throws(()=>reconstruct(backup,sql,sqlite),/new output/);
  assert.throws(()=>reconstruct({...backup,images:{}},join(dir,'bad.sql'),join(dir,'bad.sqlite')),/photographs/);
  const tamper=structuredClone(backup);tamper.tables.rc4_finance_meta[0].record_id=999;
  assert.throws(()=>reconstruct(tamper,join(dir,'bad2.sql'),join(dir,'bad2.sqlite')));
 }finally{rmSync(dir,{recursive:true,force:true})}
});
