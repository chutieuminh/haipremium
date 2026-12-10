import mysql from 'mysql2/promise';
import { sequelize } from '../config.js';
import { schemaSpec as spec } from '../services/schemaSpec.js';
const version = '20261210_schema_integrity_v1';
const apply = process.argv.includes('--apply');
const q = name => '`' + name.replaceAll('`', '``') + '`';
const values = xs => xs.map(x => "'" + x.replaceAll("'", "''") + "'").join(',');
const db = sequelize.config.database;
let conn, locked = false;
try {
  conn = await mysql.createConnection({host: sequelize.config.host, port: sequelize.config.port, user: sequelize.config.username, password: sequelize.config.password, database: db, charset:'utf8mb4', connectTimeout:10000});
  const rows = async (sql, args=[]) => (await conn.query(sql,args))[0];
  const [server] = await rows('SELECT VERSION() AS version');
  const v = server.version.match(/^(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number);
  if (!v || /mariadb/i.test(server.version) || v[0]<8 || (v[0]===8 && v[1]===0 && v[2]<16)) throw Error('MySQL 8.0.16+ required for enforced CHECK constraints.');
  if (apply) { const [lock] = await rows('SELECT GET_LOCK(?, 10) AS ok', ['hp_schema_'+db.slice(0,48)]); if (lock.ok!==1) throw Error('Migration lock unavailable'); locked=true; }
  const tables = new Set((await rows('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=?',[db])).map(r=>r.name));
  const required = new Set([...Object.keys(spec.rules),...Object.keys(spec.notNull),...Object.keys(spec.restrict),'users','refresh_tokens']);
  for(const t of required) if(!tables.has(t) && !spec.legacy.includes(t)) throw Error('Missing required table: '+t);
  if(tables.has('schema_migrations') && (await rows('SELECT version FROM schema_migrations WHERE version=?',[version])).length){console.log('Migration already recorded.');}
  else {
    const problems=[]; const plan=[];
    const count=async(sql,args=[])=>Number((await rows(sql,args))[0].n);
    const check=async(label,sql,args=[])=>{const n=await count(sql,args);if(n)problems.push(`${label}: ${n} conflicting rows/groups`);};
    const columns=await rows('SELECT TABLE_NAME AS t,COLUMN_NAME AS c,IS_NULLABLE AS nullable,COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=?',[db]);
    const column=(t,c)=>columns.find(x=>x.t===t&&x.c===c);
    for(const [t,defs] of Object.entries(spec.notNull)) if(tables.has(t)) for(const [c,def] of Object.entries(defs)){
      const col=column(t,c);if(!col)throw Error(`Missing ${t}.${c}`);
      await check(`${t}.${c} NULL`,`SELECT COUNT(*) n FROM ${q(t)} WHERE ${q(c)} IS NULL`);
      if(col.nullable==='YES')plan.push([`ALTER TABLE ${q(t)} MODIFY COLUMN ${q(c)} ${def.replace(' DEFAULT',' NOT NULL DEFAULT')}`]);
    }
    const enums=[['product_packages','accountType',spec.enumValues,spec.originalEnum,null],['orders','orderStatus',['pending','pending_payment','payment_review','paid','processing','completed','cancelled','refunded'],[],'pending']];
    for(const [t,c,target,old,defaultValue] of enums){
      const col=column(t,c);if(!col)throw Error(`Missing ${t}.${c}`);
      const allowed=[...target,...old];await check(`${t}.${c} unknown enum`,`SELECT COUNT(*) n FROM ${q(t)} WHERE ${q(c)} IS NULL OR BINARY ${q(c)} NOT IN (${allowed.map(()=>'?').join(',')})`,allowed);
      const current=[...col.type.matchAll(/'([^']*)'/g)].map(m=>m[1]);
      if(current.join('\0')!==target.join('\0')){
        const suffix=defaultValue?` DEFAULT '${defaultValue}'`:'';
        if(old.length){plan.push([`ALTER TABLE ${q(t)} MODIFY ${q(c)} ENUM(${values([...new Set([...current,...allowed])])}) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL${suffix}`]);for(let i=0;i<old.length;i++)plan.push([`UPDATE ${q(t)} SET ${q(c)}=? WHERE BINARY ${q(c)}=?`,[target[i],old[i]]]);}
        plan.push([`ALTER TABLE ${q(t)} MODIFY ${q(c)} ENUM(${values(target)}) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL${suffix}`]);
      }
    }
    const constraints=await rows('SELECT TABLE_NAME AS t,CONSTRAINT_NAME AS name,CONSTRAINT_TYPE AS kind,ENFORCED AS enforced FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=?',[db]);
    for(const [t,defs] of Object.entries(spec.rules))if(tables.has(t))for(const [name,expr] of Object.entries(defs)){
      await check(`${t}.${name}`,`SELECT COUNT(*) n FROM ${q(t)} WHERE NOT (${expr})`);
      const found=constraints.find(x=>x.t===t&&x.name===name);if(!found)plan.push([`ALTER TABLE ${q(t)} ADD CONSTRAINT ${q(name)} CHECK (${expr})`]);else if(found.kind!=='CHECK')throw Error('Constraint name conflict: '+name);else if(found.enforced==='NO')plan.push([`ALTER TABLE ${q(t)} ALTER CHECK ${q(name)} ENFORCED`]);
    }
    const indexes=await rows('SELECT TABLE_NAME AS t,INDEX_NAME AS name,NON_UNIQUE AS nonUnique,COLUMN_NAME AS c,SEQ_IN_INDEX AS seq FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? ORDER BY SEQ_IN_INDEX',[db]);
    for(const [defs,unique] of [[spec.unique,true],[spec.indexes,false]])for(const [t,entries] of Object.entries(defs))for(const [name,cols] of Object.entries(entries)){
      if(unique)await check(`${t}.${name} duplicates`,`SELECT COUNT(*) n FROM (SELECT 1 FROM ${q(t)} GROUP BY ${cols.map(q).join(',')} HAVING COUNT(*)>1) duplicates`);
      const current=indexes.filter(i=>i.t===t&&i.name===name);if(current.length){if(current.map(i=>i.c).join(',')!==cols.join(',')|| (unique&&Number(current[0].nonUnique)))throw Error('Index name conflict: '+name);}else plan.push([`ALTER TABLE ${q(t)} ADD ${unique?'UNIQUE ':''}INDEX ${q(name)} (${cols.map(q).join(',')})`]);
    }
    for(const [t,name] of Object.entries(spec.duplicates)){
      const current=indexes.filter(i=>i.t===t&&i.name===name);if(current.length===1 && Number(current[0].nonUnique)===1 && indexes.some(i=>i.t===t&&i.name!==name&&i.c===current[0].c&&Number(i.nonUnique)===0&&!indexes.some(j=>j.t===t&&j.name===i.name&&Number(j.seq)>1))) plan.push([`ALTER TABLE ${q(t)} DROP INDEX ${q(name)}`]);
    }
    const fks=await rows('SELECT k.TABLE_NAME AS t,k.COLUMN_NAME AS c,k.CONSTRAINT_NAME AS name,k.REFERENCED_TABLE_NAME AS parent,k.REFERENCED_COLUMN_NAME AS parentCol,r.DELETE_RULE AS del,r.UPDATE_RULE AS upd FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.TABLE_NAME=k.TABLE_NAME AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME WHERE k.TABLE_SCHEMA=? AND k.REFERENCED_TABLE_NAME IS NOT NULL',[db]);
    for(const [t,cols] of Object.entries(spec.restrict))if(tables.has(t))for(const c of cols){const f=fks.find(x=>x.t===t&&x.c===c);if(!f)throw Error(`Missing foreign key ${t}.${c}`);if(fks.filter(x=>x.t===t&&x.name===f.name).length!==1)throw Error('Unexpected composite foreign key '+f.name);await check(`${t}.${c} orphan`,`SELECT COUNT(*) n FROM ${q(t)} child LEFT JOIN ${q(f.parent)} parent ON child.${q(c)}=parent.${q(f.parentCol)} WHERE child.${q(c)} IS NOT NULL AND parent.${q(f.parentCol)} IS NULL`);if(!['RESTRICT','NO ACTION'].includes(f.del))plan.push([`ALTER TABLE ${q(t)} DROP FOREIGN KEY ${q(f.name)}, ADD CONSTRAINT ${q(f.name)} FOREIGN KEY (${q(c)}) REFERENCES ${q(f.parent)} (${q(f.parentCol)}) ON DELETE RESTRICT ON UPDATE ${f.upd}`]);}
    if(problems.length){console.error('Migration blocked; no changes applied:\n'+problems.join('\n'));process.exitCode=2;}
    else if(!apply){console.log(`Preflight passed. ${plan.length} operations pending; no changes applied.`);}
    else {for(const [sql,args] of plan)await rows(sql,args);await rows('CREATE TABLE IF NOT EXISTS schema_migrations (version varchar(100) NOT NULL PRIMARY KEY, appliedAt datetime NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');await rows('INSERT INTO schema_migrations (version) VALUES (?)',[version]);console.log('Migration applied: '+version);}
  }
  if (!process.exitCode) {
    const orderColumns = await rows(
      "SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='orders'",
      [db],
    );
    const names = new Set(orderColumns.map(({ name }) => name));
    const [renewalIndex] = await rows(
      "SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME='orders' AND INDEX_NAME='hp_orders_renewal' LIMIT 1",
      [db],
    );
    const changes = [];
    if (!names.has('renewalItemId')) changes.push('ADD COLUMN renewalItemId int unsigned NULL');
    if (!names.has('renewalOrderCode')) changes.push('ADD COLUMN renewalOrderCode varchar(40) NULL');
    if (!renewalIndex) changes.push('ADD INDEX hp_orders_renewal (userId, renewalItemId, orderStatus)');
    if (changes.length && apply) {
      await rows('ALTER TABLE orders ' + changes.join(', '));
      console.log('Renewal order schema applied.');
    } else if (changes.length) {
      console.log(`${changes.length} renewal schema changes pending; no changes applied.`);
    }
  }
}catch(e){console.error('Migration failed:',e.code||e.message);process.exitCode=1;}
finally{if(conn){if(locked)await conn.query('SELECT RELEASE_LOCK(?)',['hp_schema_'+db.slice(0,48)]).catch(()=>{});await conn.end();}await sequelize.close();}
