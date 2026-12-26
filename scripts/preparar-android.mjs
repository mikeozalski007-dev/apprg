// Funciona no CMD e no Linux; cria a plataforma só quando necessário e preserva alterações nativas.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

function cap(...args) {
  const result = spawnSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync('android')) cap('add', 'android');
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
const manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('android.permission.CAMERA')) {
  if (!manifest.includes('</manifest>')) throw new Error('AndroidManifest.xml inválido');
  writeFileSync(manifestPath, manifest.replace('</manifest>', '    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera.any" android:required="false" />\n</manifest>'));
}
cap('sync', 'android');