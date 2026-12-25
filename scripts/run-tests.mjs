// Runs every test in tests/ (no database, no browser). Used by `npm test`.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const files = readdirSync('tests').filter(name => /\.test\.m?js$/.test(name) || ['worker-smoke.mjs', 'content-guards.mjs'].includes(name)).sort();
const failed = files.filter(name => spawnSync(process.execPath, [`tests/${name}`], { stdio: 'inherit' }).status !== 0);
console.log(failed.length ? `FAILED: ${failed.join(', ')}` : `All ${files.length} test files passed`);
process.exit(failed.length ? 1 : 0);
