// SQLite adapter to exercise the exact production SQL in local tests.
// It is NOT a deployed Cloudflare D1 service.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function database(fresh=false){
 const sql=new DatabaseSync(':memory:');
 if(!fresh)sql.exec(readFileSync(new URL('../src/schema.sql',import.meta.url),'utf8'));
 class Prepared {
  constructor(query,args=[]){this.query=query;this.args=args}
  bind(...args){return new Prepared(this.query,args)}
  async first(){return sql.prepare(this.query).get(...this.args)||null}
  async all(){return {results:sql.prepare(this.query).all(...this.args)}}
  async run(){const r=sql.prepare(this.query).run(...this.args);return {meta:{changes:Number(r.changes)}}}
  execute(){return /^\s*SELECT/i.test(this.query)?this.all():this.run()}
 }
 return {sql,prepare:q=>new Prepared(q),async batch(statements){sql.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.execute());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}}
}
