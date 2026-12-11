import { randomBytes, createCipheriv, createDecipheriv, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip, gunzip } from 'node:zlib';
import { QueryTypes, Transaction } from 'sequelize';
import { sequelize } from '../config.js';
import { AppError } from '../common/http.js';

const derive = promisify(scrypt);
const compress = promisify(gzip);
const decompress = promisify(gunzip);
const MAGIC = Buffer.from('HPBACKUP1');
const LIMIT = 32 * 1024 * 1024;
export function validateBackupPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 256)
    throw new AppError('Mật khẩu mã hóa bản sao lưu phải từ 12 ký tự, tối đa 256 byte.', 422);
}
export async function encryptBackup(sql, password) {
  validateBackupPassword(password);
  const salt = randomBytes(16), iv = randomBytes(12);
  const key = await derive(password, salt, 32);
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(MAGIC);
    const compressed = await compress(Buffer.from(sql), { level: 6 });
    const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
    return Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), encrypted]);
  } finally { key.fill(0); }
}
export async function decryptBackup(archive, password) {
  validateBackupPassword(password);
  if (!Buffer.isBuffer(archive) || archive.length < 53 || archive.length > LIMIT + 1024*1024 || !archive.subarray(0, MAGIC.length).equals(MAGIC))
    throw new Error('Invalid backup format');
  let i = MAGIC.length;
  const salt = archive.subarray(i,i+=16), iv = archive.subarray(i,i+=12), tag = archive.subarray(i,i+=16);
  const key = await derive(password,salt,32);
  try {
    const decipher = createDecipheriv('aes-256-gcm',key,iv);
    decipher.setAAD(MAGIC); decipher.setAuthTag(tag);
    return await decompress(Buffer.concat([decipher.update(archive.subarray(i)),decipher.final()]), { maxOutputLength: LIMIT });
  } finally { key.fill(0); }
}
const quote = name => '`' + String(name).replaceAll('`','``') + '`';
export function sqlValue(value) {
  if (value == null) return 'NULL';
  if (Buffer.isBuffer(value)) return "X'" + value.toString('hex') + "'";
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw Error('Invalid numeric value');
    return String(value);
  }
  if (typeof value === 'bigint') return String(value);
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (value instanceof Date) return sequelize.escape(value);
  if (typeof value === 'object') value=JSON.stringify(value);
  return "CONVERT(X'" + Buffer.from(String(value),'utf8').toString('hex') + "' USING utf8mb4)";
}
export async function buildDatabaseSnapshot(db = sequelize) {
  const chunks = []; let size = 0, rowCount = 0;
  const append = text => { size += Buffer.byteLength(text); if (size > LIMIT) throw new AppError('Dữ liệu vượt giới hạn sao lưu 32 MB. Hãy dùng bản sao lưu MySQL của Railway.', 413); chunks.push(text); };
  append('-- Hai Premium encrypted logical database backup; restore only into an EMPTY database.\nSET NAMES utf8mb4;\nSET time_zone = "+07:00";\nSET FOREIGN_KEY_CHECKS=0;\n');
  const tableCount = await db.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ, readOnly: true }, async transaction => {
    const query = sql => db.query(sql,{transaction,type:QueryTypes.SELECT});
    const tables = await query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    if (tables.length > 100) throw Error('Too many tables');
    for (const row of tables) {
      const table = Object.values(row)[0]; const ident=quote(table);
      const schema = await query('SHOW CREATE TABLE '+ident);
      const ddl = schema[0]?.['Create Table'];
      if (!ddl) throw Error('Missing table definition');
      append('\n'+ddl+';\n');
      const keys = await query('SHOW INDEX FROM '+ident+" WHERE Key_name='PRIMARY'");
      const primary = keys.sort((a,b)=>a.Seq_in_index-b.Seq_in_index).map(k=>quote(k.Column_name));
      const order = primary.length ? ' ORDER BY '+primary.join(',') : '';
      let offset = 0;
      while(true) {
        const rows = await query('SELECT * FROM '+ident+order+' LIMIT 10 OFFSET '+offset);
        if (!rows.length) break;
        for(const record of rows) {
          const columns=Object.keys(record);
          append('INSERT INTO '+ident+' ('+columns.map(quote).join(',')+') VALUES ('+columns.map(c=>sqlValue(record[c])).join(',')+');\n');
          rowCount++;
        }
        if (rows.length<10) break;
        offset+=rows.length;
      }
    }
    return tables.length;
  });
  append('SET FOREIGN_KEY_CHECKS=1;\n');
  return {sql:chunks.join(''), tableCount,rowCount};
}
