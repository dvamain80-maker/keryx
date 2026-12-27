import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const psScript = path.join(__dirname, 'generate-icons.ps1');

if (process.platform !== 'win32') {
  console.error('generate-icons.ps1 requiere Windows (System.Drawing con Palatino Linotype).');
  process.exit(1);
}

execFileSync(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScript],
  { stdio: 'inherit' }
);
