import {build} from 'esbuild';
import {mkdir, readFile, writeFile, copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
await mkdir('dist', {recursive:true});
await build({entryPoints:['src/main.js'], bundle:true, minify:true, outfile:'dist/app.js', target:['safari15','chrome89']});
await copyFile('src/index.html','dist/index.html');
await copyFile('src/style.css','dist/style.css');
const css = await readFile('dist/style.css','utf8');
const js = await readFile('dist/app.js','utf8');
const demoHtml = (await readFile('dist/index.html','utf8'))
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
  .replace('<script src="app.js"></script>', () => '<script>' + js.replace(/<\/script/gi,'<\\/script') + '</script><script>document.getElementById("demo").click()</script>');
await writeFile('../Demo.html',demoHtml);
// The ESP32 serves the same UI entirely from flash; no CDN or filesystem upload.
const assets = [['INDEX','index.html'],['STYLE','style.css'],['APP','app.js']];
let header = '#pragma once\n#include <Arduino.h>\n';
for (const [name, path] of assets) {
  const bytes = gzipSync(await readFile('dist/'+path));
  header += `const uint8_t ${name}_GZ[] PROGMEM = {${[...bytes].join(',')}};\n`;
}
await writeFile('../firmware/MandoESP32/web_assets.h',header);
console.log('App generada en dist/ y recursos integrados en firmware.');
