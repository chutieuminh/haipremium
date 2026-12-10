import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sequelize } from '../src/config.js';
import { ProductPackage } from '../src/models.js';
import { schemaSpec as spec } from '../src/services/schemaSpec.js';
const schema=fs.readFileSync(new URL('../../database/empty-schema.sql',import.meta.url),'utf8');
const legacyUrl=new URL('../../database/legacy.sql',import.meta.url);
const legacy=fs.existsSync(legacyUrl)?fs.readFileSync(legacyUrl,'utf8'):'';
const parse=s=>new Map([...s.matchAll(/CREATE TABLE IF NOT EXISTS `([^`]+)`\s*\(([\s\S]*?)\) ENGINE/g)].map(m=>[m[1],m[2]]));
const core=parse(schema), all=new Map([...core,...parse(legacy)]);
test('schema has correct Unicode ENUM and all active model columns',()=>{
 const e=core.get('product_packages').match(/`accountType` enum\(([^)]*)\)/)[1];
 assert.deepEqual([...e.matchAll(/'([^']*)'/g)].map(m=>m[1]),ProductPackage.rawAttributes.accountType.values);
 for(const model of Object.values(sequelize.models)) {const ddl=all.get(model.tableName);if(!ddl&&spec.legacy.includes(model.tableName))continue;assert.ok(ddl,model.tableName);const cols=new Set([...ddl.matchAll(/^\s*`([^`]+)`\s+\w+/gm)].map(m=>m[1]));for(const c of Object.keys(model.rawAttributes))assert.ok(cols.has(c),`${model.tableName}.${c}`);}
});
test('schema creates parents before children and does not contain data or destructive DDL',()=>{
 const seen=new Set();for(const [name,ddl] of core){for(const m of ddl.matchAll(/REFERENCES `([^`]+)`/g))assert.ok(seen.has(m[1]),`${name} -> ${m[1]}`);seen.add(name);}
 assert.doesNotMatch(schema,/^\s*(?:DROP|INSERT|DELETE FROM|TRUNCATE)\b/im);assert.doesNotMatch(schema,/AUTO_INCREMENT\s*=/i);assert.doesNotMatch(schema,/FOREIGN_KEY_CHECKS\s*=\s*0/i);
});
test('schema and migration share all constraints, indexes and history protection',()=>{
 for(const [t,defs] of Object.entries(spec.rules).filter(([t])=>all.has(t)))for(const [name,expr] of Object.entries(defs))assert.ok(all.get(t).includes(`CONSTRAINT \`${name}\` CHECK (${expr})`),name);
 for(const [t,cols] of Object.entries(spec.restrict).filter(([t])=>all.has(t)))for(const c of cols)assert.match(all.get(t),new RegExp('FOREIGN KEY \\(`'+c+'`\\) REFERENCES `[^`]+` \\(`id`\\) ON DELETE RESTRICT'));
 for(const [t,defs] of Object.entries(spec.unique))for(const name of Object.keys(defs))assert.ok(all.get(t).includes('UNIQUE KEY `'+name+'`'));
 for(const [t,defs] of Object.entries(spec.notNull))for(const c of Object.keys(defs))assert.match(all.get(t),new RegExp('`'+c+'`[^\\n]*NOT NULL'));
 for(const [t,name] of Object.entries(spec.duplicates))assert.ok(!all.get(t).includes('KEY `'+name+'`'));
});
test('legacy tables excluded from new installs, historical delivery retained',()=>{
 for(const t of spec.legacy){assert.ok(!core.has(t));}assert.ok(core.has('inventories'));assert.ok(core.has('order_deliveries'));assert.ok(core.has('schema_migrations'));assert.doesNotMatch(core.get('orders'),/paymentMethod|paymentStatus|paymentProofPath/);
});
