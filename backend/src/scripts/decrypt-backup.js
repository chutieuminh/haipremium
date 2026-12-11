import fs from 'node:fs/promises';
import { decryptBackup } from '../services/databaseBackup.js';
const [input, output] = process.argv.slice(2);
try {
  if (!input || !output || !process.env.BACKUP_PASSWORD) throw Error('Usage: set BACKUP_PASSWORD locally, then node backend/src/scripts/decrypt-backup.js INPUT.hpbackup OUTPUT.sql');
  const archive=await fs.readFile(input);
  const sql=await decryptBackup(archive,process.env.BACKUP_PASSWORD);
  await fs.writeFile(output,sql,{flag:'wx',mode:0o600});
  console.log('SQL backup decrypted. Import into an EMPTY database only. Keep the SQL file private.');
} catch { console.error('Unable to decrypt backup: check password, format, paths, and ensure output does not already exist.'); process.exitCode=1; }
