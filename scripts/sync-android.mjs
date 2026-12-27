import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const targetDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets', 'web');

if (!fs.existsSync(distDir)) {
  console.error('Missing dist/ directory. Run "npm run build" first.');
  process.exit(1);
}

fs.rmSync(targetDir, { recursive: true, force: true });
fs.mkdirSync(targetDir, { recursive: true });
fs.cpSync(distDir, targetDir, { recursive: true });

console.log(`Synced web bundle into ${path.relative(rootDir, targetDir)}`);
