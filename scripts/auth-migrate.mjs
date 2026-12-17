import { readdirSync, readFileSync } from 'node:fs';
import { migrationSql, postgres } from './auth-postgres.mjs';

const directory = new URL('../apps/api/migrations/', import.meta.url);
const files = readdirSync(directory).filter(name => name.endsWith('.sql')).sort()
  .map(name => ({ name, source: readFileSync(new URL(name, directory), 'utf8') }));
if (!files.length) throw new Error('No auth migrations found');
postgres(migrationSql(files));
console.log('PASS local auth migrations applied or already current');
