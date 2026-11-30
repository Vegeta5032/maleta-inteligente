import {readFile,writeFile} from 'node:fs/promises';
const manifest = 'android/app/src/main/AndroidManifest.xml';
let xml = await readFile(manifest,'utf8');
if (!xml.includes('android:usesCleartextTraffic=')) xml = xml.replace('<application','<application android:usesCleartextTraffic="true"');
if (!xml.includes('xmlns:tools=')) xml = xml.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ');
if (!xml.includes('android.permission.BLUETOOTH_SCAN')) xml = xml.replace('</manifest>', `
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" android:maxSdkVersion="30" tools:replace="android:maxSdkVersion" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" tools:replace="android:maxSdkVersion" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" tools:targetApi="s" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
</manifest>`);
await writeFile(manifest,xml);
const stringsPath = 'android/app/src/main/res/values/strings.xml';
await writeFile(stringsPath,(await readFile(stringsPath,'utf8')).replace(/>Mando ESP32</g,'>Mochila<'));
const stylesPath = 'android/app/src/main/res/values/styles.xml';
let styles = await readFile(stylesPath,'utf8');
if (!styles.includes('android:windowLightStatusBar')) styles=styles.replace('<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">','<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">\n        <item name="android:windowLightStatusBar">true</item>\n        <item name="android:statusBarColor">#F6F6F8</item>\n        <item name="android:windowLightNavigationBar">true</item>\n        <item name="android:navigationBarColor">#F6F6F8</item>');
await writeFile(stylesPath,styles);
const plist = 'ios/App/App/Info.plist';
let info = await readFile(plist,'utf8');
if (!info.includes('NSBluetoothAlwaysUsageDescription')) info = info.replace('</dict>\n</plist>', '\t<key>NSBluetoothAlwaysUsageDescription</key>\n\t<string>Conectar con tu mochila para controlar su movimiento y consultar el peso por Bluetooth.</string>\n</dict>\n</plist>');
if (!info.includes('NSLocalNetworkUsageDescription')) info = info.replace('</dict>\n</plist>', '\t<key>NSLocalNetworkUsageDescription</key>\n\t<string>Conectar el mando con tu ESP32 por la red Wi-Fi local.</string>\n\t<key>NSAppTransportSecurity</key>\n\t<dict><key>NSAllowsLocalNetworking</key><true/><key>NSAllowsArbitraryLoads</key><true/></dict>\n</dict>\n</plist>');
info=info.replace('<string>Mando ESP32</string>','<string>Mochila</string>')
  .replace('Conectar el mando con tu ESP32 por la red Wi-Fi local.','Conectar la mochila por Wi-Fi para consultar el peso y controlar su movimiento.');
await writeFile(plist,info);
console.log('Configurado HTTP local y permiso de red local para iOS/Android.');
