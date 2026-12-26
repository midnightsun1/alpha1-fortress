import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';

// bundle the game (three.js included) into ONE offline html file
const r = await build({ entryPoints: ['src/main.js'], define: { 'import.meta.env.DEV': 'false' }, bundle: true, minify: true, format: 'iife', write: false, target: 'es2020' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = ['src/campaign.css','src/fortress.css'].map(f=>readFileSync(f,'utf8')).join('\n');
const html = readFileSync('src/index.html', 'utf8').replace('/*__STYLE__*/', () => '*,*::before,*::after{box-sizing:border-box}button,input,select{font:inherit;color:inherit;margin:0}button{padding:0}h3,p{margin:0}' + css).replace('/*__GAME__*/', () => js);
mkdirSync('www', { recursive: true });
writeFileSync('www/index.html', html);              // Capacitor web dir (APK)
writeFileSync('alpha1-fortress-3d.html', html);      // standalone single file (browser)
console.log('built', (html.length / 1024).toFixed(0) + ' KB');
