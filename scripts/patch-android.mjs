// Runs after `npx cap add android`: rotation + fullscreen + our launcher icon.
import { readFileSync, writeFileSync, rmSync, existsSync, mkdirSync } from 'fs';
import sharp from 'sharp';

const A = 'android/app/src/main';
// 1) allow portrait and landscape following user rotation settings and keep the activity full screen
const mf = `${A}/AndroidManifest.xml`;
let m = readFileSync(mf, 'utf8');
if (!m.includes('screenOrientation')) m = m.replace(/<activity\b/, '<activity android:screenOrientation="fullUser"');
writeFileSync(mf, m);
const st = `${A}/res/values/styles.xml`;
let s = readFileSync(st, 'utf8');
s = s.replace(/(<style name="AppTheme.NoActionBar"[^>]*>)/, '$1\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>');
writeFileSync(st, s);
const gradle = 'android/app/build.gradle';
const app = readFileSync(gradle, 'utf8');
const updated = app.replace(/versionCode\s+\d+/, 'versionCode 2').replace(/versionName\s+"[^"]*"/, 'versionName "9.1.0"');
if (!updated.includes('versionCode 2') || !updated.includes('versionName "9.1.0"')) throw new Error('Unexpected Gradle version fields');
writeFileSync(gradle, updated);
// 2) launcher icons from resources/icon.png (drop the adaptive xml so the PNGs are used)
const anydpi = `${A}/res/mipmap-anydpi-v26`;
if (existsSync(anydpi)) rmSync(anydpi, { recursive: true });
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, px] of Object.entries(sizes)) {
  const dir = `${A}/res/mipmap-${d}`; mkdirSync(dir, { recursive: true });
  for (const name of ['ic_launcher.png', 'ic_launcher_round.png']) await sharp('resources/icon.png').resize(px, px).png().toFile(`${dir}/${name}`);
}
console.log('android patched: rotation, fullscreen, icons');
