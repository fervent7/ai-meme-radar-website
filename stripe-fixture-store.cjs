'use strict';
const {DatabaseSync}=require('node:sqlite');
const {createHash,randomBytes}=require('node:crypto');
const keyDigest=value=>createHash('sha256').update(value).digest('hex');
const {realpathSync}=require('node:fs');
const {dirname,basename,join}=require('node:path');
const {tmpdir}=require('node:os');
const isolated=Symbol('private sandbox');
class FixtureStore{
 constructor(filename,mode){
  const parent=realpathSync(dirname(filename)),root=realpathSync(tmpdir());
  if(mode!==isolated&&(!parent.startsWith(join(root,'radar-stripe-fixture-'))||basename(filename)!=='state.sqlite'))throw Error('ISOLATED_FIXTURE_PATH_REQUIRED');
  this.scope=mode===isolated?'PRIVATE_SANDBOX':'ISOLATED_TEST_FIXTURE';this.db=new DatabaseSync(filename);
  this.db.exec(`PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON;
   CREATE TABLE IF NOT EXISTS consumed_logins(digest TEXT PRIMARY KEY,expires INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS users(uid TEXT PRIMARY KEY,customer TEXT UNIQUE NOT NULL);
   CREATE TABLE IF NOT EXISTS checkout_intents(uid TEXT PRIMARY KEY,intent TEXT UNIQUE NOT NULL,plan TEXT NOT NULL,created INTEGER NOT NULL,session TEXT UNIQUE);
   CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,digest TEXT NOT NULL,created INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS access(uid TEXT PRIMARY KEY REFERENCES users(uid),subscription TEXT,plan TEXT NOT NULL,until INTEGER NOT NULL,event_time INTEGER NOT NULL,verified INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS usage(uid TEXT REFERENCES users(uid),feature TEXT,event_key TEXT,units INTEGER,PRIMARY KEY(uid,feature,event_key));
   CREATE TABLE IF NOT EXISTS developer_keys(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES users(uid),digest TEXT UNIQUE NOT NULL);
   CREATE TABLE IF NOT EXISTS developer_usage(uid TEXT NOT NULL REFERENCES users(uid),minute INTEGER NOT NULL,units INTEGER NOT NULL,PRIMARY KEY(uid,minute));`);
 }
 consumeLogin(digest,expires,now){
  if(!/^[0-9a-f]{64}$/.test(digest)||!Number.isSafeInteger(now)||!Number.isSafeInteger(expires)||expires<=now||expires>now+900)return false;
  this.db.prepare('DELETE FROM consumed_logins WHERE expires<=?').run(now);
  return this.db.prepare('INSERT OR IGNORE INTO consumed_logins VALUES(?,?)').run(digest,now+900).changes===1;
 }
 bindFixture(uid,customer){if(!/^[a-zA-Z0-9_-]{1,80}$/.test(uid)||!/^cus_[a-zA-Z0-9]+$/.test(customer))throw Error('INVALID_ACCOUNT');this.db.prepare('INSERT INTO users VALUES(?,?)').run(uid,customer);}
 customer(uid){return this.db.prepare('SELECT customer FROM users WHERE uid=?').get(uid)?.customer;}
 user(customer){return this.db.prepare('SELECT uid FROM users WHERE customer=?').get(customer)?.uid;}
 intent(uid){return this.db.prepare('SELECT * FROM checkout_intents WHERE uid=?').get(uid);}
 reserveIntent(uid,intent,plan,now){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.hasSubscription(uid))throw Error('EXISTING_SUBSCRIPTION_USE_PORTAL');
   this.db.prepare('INSERT OR IGNORE INTO checkout_intents(uid,intent,plan,created) VALUES(?,?,?,?)').run(uid,intent,plan,now);
   const row=this.intent(uid);
   if(!row||row.intent!==intent||row.plan!==plan||now<row.created||now-row.created>3600)throw Error('CHECKOUT_INTENT_HELD');
   this.db.exec('COMMIT');return row;
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 recordSession(uid,intent,session){
  const result=this.db.prepare('UPDATE checkout_intents SET session=? WHERE uid=? AND intent=? AND (session IS NULL OR session=?)').run(session,uid,intent,session);
  if(result.changes!==1)throw Error('CHECKOUT_SESSION_CONFLICT');
 }
 seen(id,digest){const row=this.db.prepare('SELECT digest FROM events WHERE id=?').get(id);if(row&&row.digest!==digest)throw Error('EVENT_ID_CONFLICT');return !!row;}
 expireIntent(event,digest,{uid,intent,session}){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.seen(event.id,digest)){this.db.exec('COMMIT');return false;}
   if(this.hasSubscription(uid))throw Error('EXISTING_SUBSCRIPTION_USE_PORTAL');
   const deleted=this.db.prepare('DELETE FROM checkout_intents WHERE uid=? AND intent=? AND session=?').run(uid,intent,session);
   if(deleted.changes!==1)throw Error('CHECKOUT_EXPIRY_CONFLICT');
   this.db.prepare('INSERT INTO events VALUES(?,?,?)').run(event.id,digest,event.created);
   this.db.exec('COMMIT');return true;
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 apply(event,digest,state,now,binding=null){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   if(this.seen(event.id,digest)){this.db.exec('COMMIT');return false;}
   if(binding){
    const row=this.intent(state.uid);
    const mapped=this.customer(state.uid),owner=this.user(binding.customer);
    if(!row||row.intent!==binding.intent||(row.session!==null&&row.session!==binding.session)||row.plan!==state.plan||(mapped&&mapped!==binding.customer)||(owner&&owner!==state.uid))throw Error('CHECKOUT_BINDING_CONFLICT');
    if(row.session===null)this.recordSession(state.uid,binding.intent,binding.session);
    if(!mapped)this.bindFixture(state.uid,binding.customer);
   }
   this.db.prepare('INSERT INTO events VALUES(?,?,?)').run(event.id,digest,event.created);
   const old=this.db.prepare('SELECT * FROM access WHERE uid=?').get(state.uid);
   if(old?.subscription&&old.subscription!==state.subscription)throw Error('SUBSCRIPTION_ID_CONFLICT');
   if(!binding&&!old&&this.intent(state.uid))throw Error('CHECKOUT_COMPLETION_REQUIRED');
   if(!old||event.created>=old.event_time){
    let plan=state.plan;
    if(old&&event.created===old.event_time&&(old.plan!==plan||old.subscription!==state.subscription||old.until!==state.until))plan='free';
    this.db.prepare('INSERT INTO access VALUES(?,?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET subscription=excluded.subscription,plan=excluded.plan,until=excluded.until,event_time=excluded.event_time,verified=excluded.verified').run(state.uid,state.subscription,plan,state.until,event.created,now);
   }
   this.db.exec('COMMIT');return true;
  }catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 hasSubscription(uid){return !!this.paidState(uid)?.subscription;}
 paidState(uid){return this.db.prepare('SELECT * FROM access WHERE uid=?').get(uid);}
 access(uid,now){const row=this.paidState(uid);return row&&row.until>now&&now>=row.verified&&now-row.verified<=300?row.plan:'free';}
 refreshPaidState(previous, now){
  // A concurrent webhook owns any changed subscription, tier, period or verification.
  this.db.prepare(`UPDATE access SET verified=? WHERE uid=? AND subscription=? AND plan=?
    AND until=? AND event_time=? AND verified=? AND until>? AND verified<=?`)
    .run(now,previous.uid,previous.subscription,previous.plan,previous.until,
         previous.event_time,previous.verified,now,now);
 }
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
 developerKey(uid,action,keyId,now,allowed){
  this.db.exec('BEGIN IMMEDIATE');
  try{
   let result;
   if(action==='revoke'){
    const removed=this.db.prepare('DELETE FROM developer_keys WHERE id=? AND uid=?').run(keyId,uid);
    result=removed.changes?{status:'REVOKED'}:{status:'NOT_FOUND'};
   }else if(!allowed.has(this.access(uid,now))){
    result={status:'ENTITLEMENT_REQUIRED'};
   }else if(this.db.prepare('SELECT COUNT(*) AS count FROM developer_keys WHERE uid=?').get(uid).count>=2){
    result={status:'KEY_LIMIT'};
   }else{
    const id=randomBytes(12).toString('hex'),secret='rdr_test_'+randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO developer_keys VALUES(?,?,?)').run(id,uid,keyDigest(secret));
    result={status:'CREATED',key_id:id,key:secret};
   }
   this.db.exec('COMMIT');return result;
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 admitDeveloperRequest(secret,now,limit,allowed,ceilings=new Map()){
  if(typeof secret!=='string'||!/^rdr_test_[A-Za-z0-9_-]{43}$/.test(secret))return {status:'KEY_REQUIRED'};
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const row=this.db.prepare('SELECT uid FROM developer_keys WHERE digest=?').get(keyDigest(secret));
   let result={status:'KEY_REQUIRED'};
   if(row){
    const plan=this.access(row.uid,now);
    if(!allowed.has(plan)){
     result={status:'ENTITLEMENT_REQUIRED'};
    }else{
     limit=Math.min(limit,ceilings.get(plan)??limit);
     if(!Number.isSafeInteger(limit)||limit<1)throw Error("INVALID_QUOTA");
     const minute=Math.floor(now/60);
     this.db.prepare('DELETE FROM developer_usage WHERE minute<?').run(minute-1440);
     const used=this.db.prepare('SELECT units FROM developer_usage WHERE uid=? AND minute=?').get(row.uid,minute)?.units??0;
     if(used>=limit)result={status:'RETRY_LATER',retry_after:60-(now%60)};
     else{
      this.db.prepare('INSERT INTO developer_usage VALUES(?,?,1) ON CONFLICT(uid,minute) DO UPDATE SET units=units+1').run(row.uid,minute);
      result={status:'ADMITTED',remaining:limit-used-1};
     }
    }
   }
   this.db.exec('COMMIT');return result;
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 close(){this.db.close();}
}
function openSandboxStore(env){
 const fs=require('node:fs');
 const dir=env.RADAR_SANDBOX_STORAGE;
 if(!dir||!dir.startsWith('/')||realpathSync(dir)!==dir||basename(dir)!=='radar-stripe-sandbox'||
    dir.startsWith('/tmp/')||env.RADAR_SANDBOX_STORAGE_CONFIRMED!=='EXISTING_PRIVATE_PERSISTENT_VOLUME')
  throw Error('PRIVATE_VOLUME_REQUIRED');
 const parent=fs.statSync(dir);
 if(!parent.isDirectory()||parent.uid!==process.getuid()||(parent.mode&0o077)!==0||
    [0x01021994,0x858458f6].includes(fs.statfsSync(dir).type)||parent.dev===fs.statSync('/').dev)throw Error('DEDICATED_VOLUME_REQUIRED');
 const filename=join(dir,'billing-test.sqlite');
 // Never silently initialize an empty ledger if a volume is missing.
 for(const suffix of ['','-wal','-shm','-journal']){
  let st;
  try{st=fs.lstatSync(filename+suffix);}catch(e){if(suffix&&e.code==='ENOENT')continue;throw e;}
  if(!st.isFile()||st.uid!==parent.uid||st.nlink!==1||(st.mode&0o077)!==0)throw Error('UNSAFE_LEDGER');
 }
 return new FixtureStore(filename,isolated);
}
module.exports={FixtureStore,openSandboxStore};
