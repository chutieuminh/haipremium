import mysql from 'mysql2/promise';
import { sequelize } from '../config.js';

const version = '20261210_bundle_packages_v1';
const apply = process.argv.includes('--apply');
const quote = value => '`' + value.replaceAll('`', '``') + '`';
const dbName = sequelize.config.database;
let connection;
let locked = false;

try {
  connection = await mysql.createConnection({
    host: sequelize.config.host,
    port: sequelize.config.port,
    user: sequelize.config.username,
    password: sequelize.config.password,
    database: dbName,
    charset: 'utf8mb4',
    connectTimeout: 10000,
  });
  const query = async (sql, values = []) => (await connection.query(sql, values))[0];
  const [lock] = await query('SELECT GET_LOCK(?, 10) AS ok', [`hp_bundle_${dbName.slice(0, 40)}`]);
  if (lock.ok !== 1) throw new Error('Could not acquire database migration lock.');
  locked = true;

  await query('CREATE TABLE IF NOT EXISTS schema_migrations (version varchar(100) NOT NULL PRIMARY KEY, appliedAt datetime NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
  const [applied] = await query('SELECT version FROM schema_migrations WHERE version=?', [version]);
  const columns = await query(`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('product_packages','order_items')`, [dbName]);
  const existing = new Set(columns.map(row => `${row.tableName}.${row.columnName}`));
  const changes = [
    ['product_packages', 'components'],
    ['order_items', 'components'],
  ].filter(([table, column]) => !existing.has(`${table}.${column}`));

  if (!changes.length && applied) {
    console.log('Bundle schema is already up to date.');
  } else if (!apply) {
    console.log(`${changes.length} bundle schema changes pending; no changes applied.`);
  } else {
    for (const [table, column] of changes) {
      await query(`ALTER TABLE ${quote(table)} ADD COLUMN ${quote(column)} JSON NULL`);
    }
    if (!applied) await query('INSERT INTO schema_migrations (version) VALUES (?)', [version]);
    console.log(`Bundle schema applied: ${version}`);
  }
} catch (error) {
  console.error('Bundle migration failed:', error.code || error.message);
  process.exitCode = 1;
} finally {
  if (connection) {
    if (locked) await connection.query('SELECT RELEASE_LOCK(?)', [`hp_bundle_${dbName.slice(0, 40)}`]).catch(() => {});
    await connection.end();
  }
  await sequelize.close();
}
