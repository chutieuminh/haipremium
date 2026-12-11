import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptBackup, decryptBackup, buildDatabaseSnapshot, sqlValue } from '../src/services/databaseBackup.js';
import { encodeBase32, totpAt, matchingStep, consumeAdminOtp } from '../src/modules/auth/adminTotp.js';
import { env } from '../src/config.js';
import { Setting } from '../src/models.js';
import { encryptSecret } from '../src/common/encryption.js';
import crypto from 'node:crypto';

test('backup encryption round trip, wrong passphrase and tampered ciphertext fail',async()=>{
  const sql='CREATE TABLE test (id INT);\nINSERT INTO test VALUES (1);';
  const password='testing-only-strong-passphrase';
  const archive=await encryptBackup(sql,password);
  assert.equal(archive.includes(Buffer.from(sql)),false);
  assert.equal((await decryptBackup(archive,password)).toString(),sql);
  await assert.rejects(decryptBackup(archive,'wrong-password-12345'));
  const corrupted=Buffer.from(archive);corrupted[corrupted.length-1]^=1;
  await assert.rejects(decryptBackup(corrupted,password));
});
test('logical SQL backup includes actual table definitions and data without destructive DDL',async()=>{
  const db={transaction:async(opts,fn)=>{assert.equal(opts.readOnly,true);return fn({});},query:async(sql)=>{
    if(sql.startsWith('SHOW FULL'))return [{Tables_in_test:'users',Table_type:'BASE TABLE'}];
    if(sql.startsWith('SHOW CREATE'))return [{'Create Table':'CREATE TABLE users (id INT, name VARCHAR(40))'}];
    if(sql.startsWith('SHOW INDEX'))return [{Seq_in_index:1,Column_name:'id'}];
    if(sql.includes('LIMIT 10 OFFSET 0'))return [{id:1,name:"O'Reilly"}];
    throw Error(sql);
  }};
  const snapshot=await buildDatabaseSnapshot(db);
  assert.equal(snapshot.tableCount,1);assert.equal(snapshot.rowCount,1);
  assert.match(snapshot.sql,/CREATE TABLE users/);assert.match(snapshot.sql,/INSERT INTO /);
  assert.doesNotMatch(snapshot.sql,/DROP TABLE/);
  assert.equal(sqlValue(Buffer.from([0,255])),"X'00ff'");
  assert.equal(sqlValue("O'Reilly"),"CONVERT(X'4f275265696c6c79' USING utf8mb4)");
});
test('TOTP matches RFC 6238 SHA1 vector and rejects replay',()=>{
  const secret=encodeBase32(Buffer.from('12345678901234567890'));
  assert.equal(totpAt(secret,1),'287082');
  assert.equal(matchingStep(secret,'287082',-1,59000),1);
  assert.equal(matchingStep(secret,'287082',1,59000),null);
});
test('admin OTP requires valid code, tracks replay, one-time recovery and locks repeated failures',async t=>{
  const previous=env.inventoryKey;env.inventoryKey='test-key-not-for-production';
  t.after(()=>{env.inventoryKey=previous;});
  const secret=encodeBase32(Buffer.from('12345678901234567890'));
  const recovery='0123456789ABCDEF01234567';
  const row={value:JSON.stringify({secret:encryptSecret(secret),lastStep:-1,recovery:[crypto.createHash('sha256').update(recovery).digest('hex')]}),async save(){}};
  t.mock.method(Setting,'findOne',async()=>row);
  const tx={LOCK:{UPDATE:'UPDATE'}};
  assert.equal(await consumeAdminOtp(1,'',tx),'required');
  const code=totpAt(secret,Math.floor(Date.now()/30000));
  assert.equal(await consumeAdminOtp(1,code,tx),'ok');assert.equal(await consumeAdminOtp(1,code,tx),'invalid');
  assert.equal(await consumeAdminOtp(1,recovery,tx),'ok');assert.equal(await consumeAdminOtp(1,recovery,tx),'invalid');
  for(let i=0;i<4;i++)assert.equal(await consumeAdminOtp(1,'bad',tx),'invalid');
  assert.equal(await consumeAdminOtp(1,code,tx),'locked');
});

test('stored backup decrypt requires admin password and returns SQL attachment without caching',async t=>{
  const { decryptStoredBackup }=await import('../src/modules/system/admin.controller.js');
  const { default:fs }=await import('node:fs/promises');
  const { default:bcrypt }=await import('bcryptjs');
  const { AuditLog }=await import('../src/models.js');
  const sql='CREATE TABLE example (id INT);';
  const backupPassword='backup-test-passphrase';
  const adminPassword='admin-test-passphrase';
  const archive=await encryptBackup(sql,backupPassword);
  const name='hp-backup-20261211T111411Z-0a6df407-7abb-4c31-9594-b82efd6d317b.hpbackup';
  const req={params:{filename:name},body:{backupPassword,superAdminPassword:'incorrect'},user:{id:1,role:'admin',passwordHash:await bcrypt.hash(adminPassword,4)},headers:{},ip:'127.0.0.1'};
  t.mock.method(AuditLog,'create',async()=>({}));
  t.mock.method(fs,'mkdir',async()=>{});
  t.mock.method(fs,'lstat',async()=>({isDirectory:()=>true,isFile:()=>true,isSymbolicLink:()=>false,size:archive.length}));
  t.mock.method(fs,'realpath',async p=>String(p));
  t.mock.method(fs,'access',async()=>{});
  t.mock.method(fs,'readFile',async()=>archive);
  const res={headers:{},set(v){Object.assign(this.headers,v);},attachment(v){this.filename=v;},end(v){this.body=v;}};
  await assert.rejects(decryptStoredBackup(req,res),{statusCode:422});
  assert.equal(res.body,undefined);
  req.body.superAdminPassword=adminPassword;
  req.body.backupPassword='wrong-backup-passphrase';
  await assert.rejects(decryptStoredBackup(req,res),{statusCode:422});
  assert.equal(res.body,undefined);
  req.body.backupPassword=backupPassword;
  await decryptStoredBackup(req,res);
  assert.equal(res.body.toString(),sql);
  assert.equal(res.filename,name.replace('.hpbackup','.sql'));
  assert.match(res.headers['Cache-Control'],/no-store/);
});

test('integration settings preserve defaults, reject invalid input and never accept unknown providers',async()=>{
  const {parseIntegrationSettings,validateIntegrationSettings}=await import('../src/services/integrationSettings.js');
  assert.deepEqual(parseIntegrationSettings([]).google,{login:true,registration:true});
  assert.equal(parseIntegrationSettings([{key:'integration_google',value:'{"login":false,"registration":true}'}]).google.login,false);
  assert.throws(()=>validateIntegrationSettings('google',{login:'false',registration:true}),{statusCode:422});
  assert.throws(()=>validateIntegrationSettings('__proto__',{}),{statusCode:422});
  assert.deepEqual(validateIntegrationSettings('telegram',{orders:true,renewals:true,support:false,heading:' test ',token:'not stored'}),{orders:true,renewals:true,support:false,heading:'test'});
});
