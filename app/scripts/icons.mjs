import {chromium} from 'playwright';
import {writeFile,mkdir,readdir} from 'node:fs/promises';
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:1024,height:1024},deviceScaleFactor:1});
const mark='<g fill="none" stroke="#C9182B" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"><path d="M438 346v-30a74 74 0 0 1 148 0v30"/><rect x="326" y="347" width="372" height="397" rx="106"/><path d="M424 483h176"/><rect x="396" y="557" width="232" height="125" rx="38"/><path d="M326 466h-32v153h32m372-153h32v153h-32"/></g>';
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><path fill="#FFFFFF" d="M0 0h1024v1024H0z"/>${mark}</svg>`;
await mkdir('assets',{recursive:true}); await writeFile('assets/icon.svg',svg);
await page.setContent(`<style>body{margin:0}svg{width:100vw;height:100vh}</style>${svg}`);
await page.screenshot({path:'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'});
for(const [density,size] of Object.entries({mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192})){
  await page.setViewportSize({width:size,height:size});
  for(const name of ['ic_launcher','ic_launcher_round']) await page.screenshot({path:`android/app/src/main/res/mipmap-${density}/${name}.png`});
  await page.setViewportSize({width:size*108/48,height:size*108/48});
  await page.screenshot({path:`android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`});
}
await writeFile('android/app/src/main/res/values/ic_launcher_background.xml','<resources><color name="ic_launcher_background">#FFFFFF</color></resources>');
// Light launch screen matching Mochila's interface.
const splash='<layer-list xmlns:android="http://schemas.android.com/apk/res/android"><item android:drawable="@color/mando_background"/></layer-list>';
await writeFile('android/app/src/main/res/values/mando_colors.xml','<resources><color name="mando_background">#F6F6F8</color></resources>');
await writeFile('android/app/src/main/res/drawable/splash.xml',splash);
for (const dir of await readdir('android/app/src/main/res')) if(dir.startsWith('drawable')) {
  const files=await readdir('android/app/src/main/res/'+dir);
  if(files.includes('splash.png')) {
    const {unlink}=await import('node:fs/promises'); await unlink(`android/app/src/main/res/${dir}/splash.png`);
    await writeFile(`android/app/src/main/res/${dir}/splash.xml`,splash);
  }
}
const launchDir='ios/App/App/Assets.xcassets/Splash.imageset';
await page.setContent('<style>body{margin:0;background:#F6F6F8}</style>');
await page.setViewportSize({width:16,height:16});
for(const file of await readdir(launchDir)) if(file.endsWith('.png')) await page.screenshot({path:launchDir+'/'+file});
await browser.close();console.log('Iconos y pantallas de inicio personalizados.');
