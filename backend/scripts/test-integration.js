// Cross-platform "INTEGRATION=1 npm test" (works on Windows shells too).
const { spawnSync } = require('node:child_process');
const r = spawnSync(process.execPath, ['--test'], { stdio: 'inherit', env: { ...process.env, INTEGRATION: '1' } });
process.exit(r.status ?? 1);
