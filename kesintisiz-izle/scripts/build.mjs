// extension/ klasörünü mağazaya yüklenebilir zip'e dönüştürür: dist/kesintisiz-izle-vX.Y.Z.zip
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const m = JSON.parse(readFileSync(new URL('../extension/manifest.json', import.meta.url), 'utf8'));
const out = new URL('../dist/', import.meta.url).pathname;
const zip = out + 'kesintisiz-izle-v' + m.version + '.zip';
mkdirSync(out, { recursive: true });
rmSync(zip, { force: true });
execFileSync('zip', ['-r', '-X', '-q', zip, '.', '-x', '.*', '*/.*'], {
  cwd: new URL('../extension/', import.meta.url).pathname, stdio: 'inherit'
});
console.log('Oluşturuldu: ' + zip);
