import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { MotorController } from './controller.mjs';
import { WeightMonitor, weightView } from './weight.mjs';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { BleTransport } from './ble-transport.mjs';
const $ = id => document.getElementById(id);
let demo = false, pointer = null, nativeActive = true, currentDirection = 0;
let sample = null, calibrationBusy = false, calibrationTared = false, expectedTare = null, tareDeadline = 0;
let demoWeight = 6.40, demoTareRevision = 1, demoTareUntil = 0;
const embedded = !Capacitor.isNativePlatform() && !['localhost', '127.0.0.1', ''].includes(location.hostname);
const useBluetooth = Capacitor.isNativePlatform();
const hasWeightWidget = Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('PesoBridge');
const pesoBridge = registerPlugin('PesoBridge');
const referenceKey = 'mochila.weightReference';
const alertDropGrams = 40;
const maxStableSpreadGrams = 20;
const grams = kg => Math.round(kg * 1000);
let reference = Number.parseFloat(localStorage.getItem(referenceKey));
let recentWeights = [];
let sendingAlert = false;
let referenceVersion = 0;
$('weight-reminder').hidden = !hasWeightWidget;

function updateReferenceUI(message) {
  if (!hasWeightWidget) return;
  const armed = Number.isFinite(reference);
  $('weight-reference').textContent = armed ? 'Desactivar aviso' : 'Guardar referencia y activar aviso';
  $('weight-reference').disabled = demo || sendingAlert || (!armed && !stableWeightAvailable());
  $('weight-reminder-status').textContent = demo ? 'Disponible con una lectura real.' :
    message || (armed ? 'Referencia: ' + reference.toFixed(2) + ' kg · Umbral: ' + alertDropGrams + ' g' :
      'Avisa si el peso baja al menos ' + alertDropGrams + ' g.');
}
updateReferenceUI();

function stableWeightAvailable() {
  return recentWeights.length === 3 && grams(Math.max(...recentWeights) - Math.min(...recentWeights)) <= maxStableSpreadGrams;
}
function clearReference() {
  reference = NaN;
  referenceVersion++;
  localStorage.removeItem(referenceKey);
  if (hasWeightWidget) void pesoBridge.saveReference({kg: null}).catch(() => {});
}
$('weight-reference').onclick = async () => {
  if (demo || sendingAlert) return;
  if (Number.isFinite(reference)) {
    clearReference();
    updateReferenceUI();
    return;
  }
  const version = referenceVersion;
  try {
    if (!(await pesoBridge.authorizeAlerts()).allowed) {
      updateReferenceUI('Activa las notificaciones de Mochila en Ajustes.');
      return;
    }
    if (version !== referenceVersion || demo || currentDirection || !stableWeightAvailable()) return;
    reference = recentWeights.reduce((sum, kg) => sum + kg, 0) / recentWeights.length;
    localStorage.setItem(referenceKey, String(reference));
    if (hasWeightWidget) void pesoBridge.saveReference({kg: reference}).catch(() => {});
    updateReferenceUI();
  } catch {
    updateReferenceUI('No se pudo activar el aviso.');
  }
};

$('weight-drop-dismiss').onclick = () => { $('weight-drop').hidden = true; };

function formatDrop(dropGrams) {
  return dropGrams >= 1000 ? (dropGrams / 1000).toFixed(2) + ' kg' : dropGrams + ' g';
}

function showWeightDrop(dropGrams) {
  $('weight-drop').hidden = false;
  $('weight-drop-detail').textContent = 'La mochila pesa ' + formatDrop(dropGrams) + ' menos que tu referencia.';
}

function handleWidgetSample(value) {
  if (!hasWeightWidget) return;
  const kg = value.weightKg;
  if (demo || !controller.connected || document.hidden || !nativeActive || currentDirection ||
      calibrationBusy || expectedTare !== null || $('calibration-dialog').hasAttribute('open') ||
      value.status !== 'ready' || value.calibrated !== true || !Number.isFinite(kg) || kg < 0 || kg > 200) {
    recentWeights = [];
    updateReferenceUI();
    return;
  }
  recentWeights = [...recentWeights.slice(-2), kg];
  updateReferenceUI();
  if (!stableWeightAvailable()) return;
  const stableKg = recentWeights.reduce((sum, reading) => sum + reading, 0) / recentWeights.length;
  void pesoBridge.saveWeight({kg: stableKg, referenceKg: Number.isFinite(reference) ? reference : null}).catch(() => {});
  if (sendingAlert || !Number.isFinite(reference) || grams(reference - Math.max(...recentWeights)) < alertDropGrams) return;

  sendingAlert = true;
  const version = referenceVersion;
  const dropGrams = grams(reference - stableKg);
  showWeightDrop(dropGrams);
  void pesoBridge.notifyDrop({grams: dropGrams}).then(() => {
    if (version === referenceVersion) clearReference();
  }).catch(() => {
    $('message').textContent = 'No se pudo enviar la notificación. Revisa los permisos en Ajustes.';
  }).finally(() => {
    sendingAlert = false;
    updateReferenceUI();
  });
}
function canCustomBleScan() {
  const header = Capacitor.PluginHeaders?.find(plugin => plugin.name === 'BluetoothLe');
  if (header) return header.methods?.some(method => method.name === 'requestLEScan');
  return typeof BleClient.requestLEScan === 'function' && typeof BleClient.stopLEScan === 'function';
}

function setBleStatus(text, spinning = true) {
  const status = $('ble-scan-status');
  status.querySelector('span:last-child').textContent = text;
  status.querySelector('.ble-pulse').hidden = !spinning;
}

function pickBleDevice(client, serviceUuid) {
  if (!canCustomBleScan()) return client.requestDevice({services: [serviceUuid]});
  const dialog = $('ble-dialog'), list = $('ble-devices');
  list.innerHTML = '<div class="ble-empty">Enciende tu mochila y acércala al teléfono.</div>';
  setBleStatus('Buscando tu mochila cercana…', true);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else { dialog.setAttribute('open', ''); document.body.classList.add('dialog-fallback'); }

  return new Promise((resolve, reject) => {
    const found = new Map();
    let settled = false, timer = null;
    const closeDialog = () => {
      if (typeof dialog.close === 'function') { if (dialog.open) dialog.close(); }
      else dialog.removeAttribute('open');
      document.body.classList.remove('dialog-fallback');
    };
    const cleanup = async () => {
      clearTimeout(timer);
      $('ble-close').onclick = $('ble-cancel').onclick = null;
      dialog.oncancel = null;
      try { await client.stopLEScan(); } catch { /* ignore */ }
      closeDialog();
    };
    const finish = async (fn, value) => {
      if (settled) return;
      settled = true;
      await cleanup();
      fn(value);
    };
    $('ble-close').onclick = $('ble-cancel').onclick = () => void finish(reject, Error('Búsqueda cancelada.'));
    dialog.oncancel = e => { e.preventDefault(); void finish(reject, Error('Búsqueda cancelada.')); };
    timer = setTimeout(() => {
      if (!settled) setBleStatus(found.size ? 'Elige tu mochila para conectar.' : 'No se encontró ninguna mochila cercana.', false);
    }, 12000);

    void client.requestLEScan({services: [serviceUuid]}, result => {
      if (settled || !result?.device?.deviceId) return;
      const id = result.device.deviceId;
      if (found.has(id)) return;
      if (!found.size) list.innerHTML = '';
      found.set(id, result.device);
      setBleStatus('Mochila encontrada. Toca para conectar:', false);

      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ble-device';
      item.setAttribute('role', 'listitem');
      const rssi = Number.isFinite(result.rssi) ? `Señal ${result.rssi > -70 ? 'excelente' : result.rssi > -85 ? 'buena' : 'débil'}` : 'Bluetooth LE';
      item.innerHTML = `<span class="ble-device-info"><span class="ble-device-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7V5a4 4 0 0 1 8 0v2M7 6h10a3 3 0 0 1 3 3v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a3 3 0 0 1 3-3Z"/></svg></span><span><span class="ble-device-name"></span><span class="ble-device-sub"></span></span></span><span class="ble-device-action">Conectar →</span>`;
      item.querySelector('.ble-device-name').textContent = result.device.name || result.localName || 'Mochila';
      item.querySelector('.ble-device-sub').textContent = rssi;
      item.onclick = () => void finish(resolve, result.device);
      list.appendChild(item);
    }).catch(error => void finish(reject, error));
  });
}

const ble = new BleTransport(BleClient, () => {
  pointer = null; controller.connected = false;
  controller.stop('Bluetooth desconectado. Vuelve a pulsar Conectar.');
}, 1000, pickBleDevice);
$('connection-settings').hidden = useBluetooth;
function networkHelp() { return useBluetooth ? 'Activa Bluetooth y elige Mochila al conectar.' : 'Únete a la red Wi-Fi Mando-ESP32 (firmware Wi-Fi).'; }
$('network-help').textContent = networkHelp();
$('address').value = embedded ? location.host : (localStorage.getItem('esp-address') || '192.168.4.1');
$('address').disabled = embedded;
function baseURL() {
  const address = $('address').value.trim(), [ip, port] = address.split(':'), parts = ip.split('.').map(Number);
  if (!/^\d+\.\d+\.\d+\.\d+(?::\d+)?$/.test(address) || parts.some(n => n < 0 || n > 255) ||
      !(parts[0] === 10 || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 127 && parts[3] === 1)) ||
      (port && (+port < 1 || +port > 65535))) throw Error('Introduce una IP local válida, por ejemplo 192.168.4.1');
  return 'http://' + address;
}
function requestError(json, status) {
  const error = Error(json?.error || 'La mochila rechazó la solicitud');
  error.status = status; error.code = json?.code; return error;
}
async function request(path, data) {
  if (demo) {
    if (path === '/api/status') return {device: 'MandoESP32', protocol: 2, ready: true, motors: 2, pwm: false};
    if (path === '/api/acquire') return {ticket: 'demo'};
    if (path === '/api/weight/tare') { demoTareUntil = Date.now() + 600; return {status: 'taring', expectedTareRevision: demoTareRevision + 1}; }
    if (path === '/api/weight/calibrate') demoWeight = Number(data.massKg);
    if (path === '/api/weight' || path === '/api/weight/calibrate') {
      if (demoTareUntil && Date.now() >= demoTareUntil) { demoTareUntil = 0; ++demoTareRevision; demoWeight = 0; }
      return {status: demoTareUntil ? 'taring' : 'ready', weightKg: demoTareUntil ? null : demoWeight, calibrated: true, tareRevision: demoTareRevision, tareReady: !demoTareUntil};
    }
    return {ok: true};
  }
  if (useBluetooth) return ble.request(path, data);
  const url = baseURL() + path;
  const body = data === undefined ? undefined : new URLSearchParams(Object.entries(data).map(([k,v]) => [k, String(v)])).toString();
  const headers = {'Content-Type':'application/x-www-form-urlencoded'};
  if (Capacitor.isNativePlatform()) {
    const response = await CapacitorHttp.request({url, method: body === undefined ? 'GET':'POST', headers, data: body,
      connectTimeout: 1200, readTimeout: 1200, responseType:'json', disableRedirects: true});
    const json = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
    if (response.status < 200 || response.status >= 300) throw requestError(json, response.status);
    return json;
  }
  const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), 1200);
  try {
    const response = await fetch(url, {method: body === undefined ? 'GET':'POST', body, headers, signal: abort.signal, cache:'no-store', redirect:'error'});
    const json = await response.json();
    if (!response.ok) throw requestError(json, response.status);
    return json;
  } catch (error) {
    if (error.name === 'AbortError' || error instanceof TypeError) throw Error('No responde. Revisa la red Wi-Fi de la mochila y el permiso de red local.');
    throw error;
  } finally { clearTimeout(timeout); }
}
function renderWeight() {
  const view = weightView(sample);
  $('weight-value').textContent = view.value;
  $('weight-status').textContent = currentDirection ? 'Detén la mochila para una lectura estable' : demo && view.state === 'ready' ? 'Peso simulado · Demostración' : view.label;
  document.querySelector('.weight-card').dataset.state = view.state;
}
function renderCalibration() {
  const moving = !!currentDirection;
  const available = controller.connected && !['disconnected','stale','unsupported'].includes(sample?.status) && !!sample;
  $('calibrate-open').disabled = !available || moving || calibrationBusy || expectedTare !== null;
  $('tare').disabled = !available || moving || calibrationBusy || expectedTare !== null;
  $('calibration-mass').disabled = moving || calibrationBusy || !calibrationTared;
  $('calibration-save').disabled = !available || moving || calibrationBusy || !calibrationTared || expectedTare !== null;
  if (moving && $('calibration-dialog').hasAttribute('open')) $('calibration-message').textContent = 'Detén la mochila antes de calibrar.';
  updateMovementDisabled();
}
function updateMovementDisabled() {
  const locked = $('calibration-dialog').hasAttribute('open') || calibrationBusy || expectedTare !== null;
  $('forward').disabled = $('reverse').disabled = !controller.connected || locked;
  for (const button of document.querySelectorAll('[data-target]')) button.disabled = !!currentDirection || locked;
}
function closeCalibration() {
  const dialog = $('calibration-dialog');
  if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  document.body.classList.remove('dialog-fallback'); updateMovementDisabled();
}
function receiveSample(value) {
  sample = value;
  if (expectedTare !== null) {
    if (value.lastError === 'storage_error') {
      expectedTare = null; calibrationTared = false;
      $('calibration-message').textContent = 'No se pudo guardar el cero en la memoria de la mochila.';
    } else if (typeof value.tareRevision === 'number' && value.tareRevision >= expectedTare && value.status !== 'taring') {
      expectedTare = null; calibrationTared = true;
      $('calibration-message').textContent = 'Cero ajustado. Añade el peso conocido y guarda la calibración.';
    } else if (value.lastError === 'tare_timeout' || Date.now() > tareDeadline) {
      expectedTare = null; calibrationTared = false;
      $('calibration-message').textContent = 'No se pudo ajustar el cero. Revisa el sensor y vuelve a intentarlo.';
    }
  }
  renderWeight(); renderCalibration(); handleWidgetSample(value);
}
const weight = new WeightMonitor(request, receiveSample);
function syncWeight() {
  if (controller.connected && !document.hidden && nativeActive) weight.start();
  else {
    weight.stop();
    if (document.hidden || !nativeActive) { recentWeights = []; updateReferenceUI(); sample = {status: 'stale', weightKg: null, calibrated: false}; renderWeight(); renderCalibration(); }
  }
}
const controller = new MotorController(request, state => {
  currentDirection = state.direction;
  if (!state.connected || currentDirection) { recentWeights = []; updateReferenceUI(); }
  $('connection-label').textContent = state.connected ? (demo ? 'Demo conectada' : 'Conectada') : 'Sin conexión';
  $('led').classList.toggle('online', state.connected);
  updateMovementDisabled();
  $('address').disabled = embedded || state.connected;
  $('connect').disabled = state.connected;
  $('forward').classList.toggle('active', state.direction === 1);
  $('reverse').classList.toggle('active', state.direction === -1);
  document.querySelector('.motor-visual').classList.toggle('running', !!state.direction);
  document.querySelector('.motor-visual').classList.toggle('reversing', state.direction === -1);
  $('motor-state').textContent = state.direction ? 'EN MOVIMIENTO' : 'DETENIDO';
  $('motion-label').textContent = state.direction === 1 ? 'AVANCE' : state.direction === -1 ? 'REVERSA' : 'EN ESPERA';
  for (const button of document.querySelectorAll('[data-target]')) {
    button.setAttribute('aria-pressed', String(button.dataset.target === state.target));
  }
  if (!state.connected) sample = null;
  if (state.message) $('message').textContent = state.message;
  renderWeight(); renderCalibration(); syncWeight();
});
$('connect').onclick = async () => {
  $('connect').disabled = true;
  $('demo').disabled = true;
  try {
    if (!demo && useBluetooth) { $('message').textContent = 'Buscando tu mochila por Bluetooth…'; await ble.connect(); }
    else if (!demo) { baseURL(); localStorage.setItem('esp-address', $('address').value.trim()); }
    await controller.connect();
    if (!controller.connected && !demo && useBluetooth) await ble.disconnect();
  }
  catch (e) { $('message').textContent = e.message || 'No se pudo conectar. Revisa Bluetooth y el permiso de la app.'; }
  finally { $('connect').disabled = controller.connected; $('demo').disabled = false; }
};
for (const button of document.querySelectorAll('[data-target]')) button.onclick = () => controller.setTarget(button.dataset.target);
for (const [id, direction] of [['forward',1], ['reverse',-1]]) {
  const button = $(id);
  button.addEventListener('contextmenu', e => e.preventDefault());
  button.addEventListener('pointerdown', e => {
    if (pointer !== null || e.button !== 0 || document.hidden || calibrationBusy || expectedTare !== null || $('calibration-dialog').hasAttribute('open')) return;
    e.preventDefault(); pointer = e.pointerId; button.setPointerCapture(pointer); controller.hold(direction);
  });
  const release = e => { if (e.pointerId === pointer) { pointer = null; controller.stop(); } };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('keydown', e => {
    if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat && !calibrationBusy && expectedTare === null && !$('calibration-dialog').hasAttribute('open')) controller.hold(direction); }
  });
  button.addEventListener('keyup', e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); controller.stop(); } });
}
function releaseAll() { pointer = null; controller.stop(); }
$('stop').onclick = releaseAll;
window.addEventListener('blur', releaseAll);
window.addEventListener('pagehide', () => { weight.stop(); releaseAll(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); syncWeight(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { releaseAll(); if ($('calibration-dialog').hasAttribute('open')) closeCalibration(); } });
if (Capacitor.isNativePlatform()) App.addListener('appStateChange', state => { nativeActive = state.isActive; if (!state.isActive) releaseAll(); syncWeight(); });
$('demo').onclick = async () => {
  if (controller.connected || controller.direction) await controller.stop();
  if (useBluetooth) await ble.disconnect();
  weight.stop(); demo = !demo; controller.connected = false; sample = null;
  expectedTare = null; calibrationTared = false; demoWeight = 6.40; demoTareUntil = 0;
  $('demo-banner').hidden = !demo;
  $('demo').textContent = demo ? 'Salir de demo' : 'Explorar demo';
  $('network-help').textContent = demo ? 'Simulación. No se envían órdenes a la mochila.' : networkHelp();
  recentWeights = []; updateReferenceUI();
  if (demo) await controller.connect(); else controller.emit('Lista para conectar con tu mochila.');
};
$('calibrate-open').onclick = () => {
  if (!controller.connected || currentDirection) return;
  calibrationTared = false; $('calibration-mass').value = '';
  $('calibration-message').textContent = 'Primero ajusta el cero con la mochila vacía.';
  recentWeights = []; updateReferenceUI();
  const dialog = $('calibration-dialog');
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else { dialog.setAttribute('open', ''); document.body.classList.add('dialog-fallback'); }
  renderCalibration(); updateMovementDisabled();
};
$('calibration-close').onclick = closeCalibration;
$('calibration-dialog').addEventListener('close', () => { document.body.classList.remove('dialog-fallback'); updateMovementDisabled(); });
$('tare').onclick = async () => {
  if (!controller.connected || currentDirection || calibrationBusy || expectedTare !== null) return;
  calibrationBusy = true; calibrationTared = false; renderCalibration();
  $('calibration-message').textContent = 'Mantén la mochila vacía y quieta…';
  try {
    const result = await request('/api/weight/tare', {});
    if (!Number.isFinite(result.expectedTareRevision)) throw Error('Actualiza el programa de la mochila para ajustar el cero.');
    if (!demo) clearReference();
    expectedTare = result.expectedTareRevision; tareDeadline = Date.now() + 8000;
    receiveSample({...sample, status: 'taring', weightKg: null});
    weight.refresh();
  } catch (error) { $('calibration-message').textContent = error.status === 404 ? 'Actualiza el programa de tu mochila.' : error.message; }
  finally { calibrationBusy = false; renderCalibration(); }
};
$('calibration-form').onsubmit = async e => {
  e.preventDefault();
  if (!controller.connected || currentDirection || calibrationBusy || !calibrationTared || expectedTare !== null) return;
  const massKg = Number($('calibration-mass').value);
  if (!Number.isFinite(massKg) || massKg <= 0.01 || massKg > 200) { $('calibration-message').textContent = 'Introduce un peso conocido mayor que 0.01 kg y hasta 200 kg.'; return; }
  calibrationBusy = true; renderCalibration();
  try {
    const result = await request('/api/weight/calibrate', {massKg});
    receiveSample(result);
    $('calibration-message').textContent = 'Calibración guardada. Ya puedes retirar el peso de referencia.';
    calibrationTared = false; weight.refresh();
  } catch (error) { $('calibration-message').textContent = error.status === 404 ? 'Actualiza el programa de tu mochila.' : error.message; }
  finally { calibrationBusy = false; renderCalibration(); }
};
