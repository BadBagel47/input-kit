// Puts the test page and the kit together in dist/.
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
rmSync(at('dist'), { recursive: true, force: true });
cpSync(at('site'), at('dist'), { recursive: true });
cpSync(at('src'), at('dist/kit'), { recursive: true });
console.log('dist/ is ready');
