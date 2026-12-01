'use strict';
const {DatabaseSync}=require('node:sqlite');
const {realpathSync}=require('node:fs');
const {dirname,basename,join}=require('node:path');
const {tmpdir}=require('node:os');
class FixtureStore{
 constructor(filename){
  const parent=realpathSync(dirname(filename)),root=realpathSync(tmpdir());
  if(!parent.startsWith(join(root,'radar-stripe-fixture-'))||basename(filename)!=='state.sqlite')throw Error('ISOLATED_FIXTURE_PATH_REQUIRED');
  this.scope='ISOLATED_TEST_FIXTURE';this.db=new DatabaseSync(filename);
  this.db.exec(`PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS users(uid TEXT PRIMARY KEY,customer TEXT UNIQUE NOT NULL);
   CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,digest TEXT NOT NULL,created INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS access(uid TEXT PRIMARY KEY REFERENCES users(uid),subscription TEXT,plan TEXT NOT NULL,until INTEGER NOT NULL,event_time INTEGER NOT NULL,verified INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS usage(uid TEXT REFERENCES users(uid),feature TEXT,event_key TEXT,units INTEGER,PRIMARY KEY(uid,feature,event_key));`);
 }
 bindFixture(uid,customer){if(!/^[a-zA-Z0-9_-]{1,80}$/.test(uid)||!/^cus_[a-zA-Z0-9]+$/.test(customer))throw Error('INVALID_ACCOUNT');this.db.prepare('INSERT INTO users VALUES(?,?)').run(uid,customer);}
 customer(uid){return this.db.prepare('SELECT customer FROM users WHERE uid=?').get(uid)?.customer;}
 user(customer){return this.db.prepare('SELECT uid FROM users WHERE customer=?').get(customer)?.uid;}
 seen(id,digest){const row=this.db.prepare('SELECT digest FROM events WHERE id=?').get(id);if(row&&row.digest!==digest)throw Error('EVENT_ID_CONFLICT');return !!row;}
 apply(event,digest,state,now){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.seen(event.id,digest)){this.db.exec('COMMIT');return false;}
   this.db.prepare('INSERT INTO events VALUES(?,?,?)').run(event.id,digest,event.created);
   const old=this.db.prepare('SELECT * FROM access WHERE uid=?').get(state.uid);
   if(!old||event.created>=old.event_time){
    let plan=state.plan;
    if(old&&event.created===old.event_time&&(old.plan!==plan||old.subscription!==state.subscription||old.until!==state.until))plan='free';
    this.db.prepare('INSERT INTO access VALUES(?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET subscription=excluded.subscription,plan=excluded.plan,until=excluded.until,event_time=excluded.event_time,verified=excluded.verified').run(state.uid,state.subscription,plan,state.until,event.created,now);
   }
   this.db.exec('COMMIT');return true;
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 hasSubscription(uid){return !!this.db.prepare('SELECT subscription FROM access WHERE uid=?').get(uid)?.subscription;}
 access(uid,now){const row=this.db.prepare('SELECT * FROM access WHERE uid=?').get(uid);return row&&row.until>now&&now>=row.verified&&now-row.verified<=300?row.plan:'free';}
 recordUsage(uid,feature,key,units){
  if(!['history','alerts','exports','automation','api'].includes(feature)||!this.customer(uid)||!/^[-a-zA-Z0-9]{1,80}$/.test(key)||!Number.isSafeInteger(units)||units<1||units>1000)throw Error('INVALID_USAGE');
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const old=this.db.prepare('SELECT units FROM usage WHERE uid=? AND feature=? AND event_key=?').get(uid,feature,key);
   if(old){if(old.units!==units)throw Error('USAGE_ID_CONFLICT');this.db.exec('COMMIT');return false;}
   this.db.prepare('INSERT INTO usage VALUES(?,?,?,?)').run(uid,feature,key,units);
   this.db.exec('COMMIT');return true;
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 close(){this.db.close();}
}
module.exports={FixtureStore};
