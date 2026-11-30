// Fixed 20-byte packets work with the minimum BLE ATT MTU (23).
export const BLE = Object.freeze({
  service: '14d20000-7b6d-4f20-9b52-2e678e491f10',
  command: '14d20001-7b6d-4f20-9b52-2e678e491f10',
  reply: '14d20002-7b6d-4f20-9b52-2e678e491f10',
  status: '14d20003-7b6d-4f20-9b52-2e678e491f10',
  weight: '14d20004-7b6d-4f20-9b52-2e678e491f10',
});
export const OPS = Object.freeze({acquire: 1, motor: 2, stop: 3, tare: 4, calibrate: 5});
const states = ['disconnected', 'stale', 'uncalibrated', 'taring', 'ready'];
const errors = [null, 'busy', 'invalid_command', 'sensor_unavailable', 'tare_required', 'unstable', 'tare_busy', 'invalid_mass', 'storage_error', 'tare_timeout', 'sensor_saturated'];
function packet(value) {
  if (!(value instanceof DataView) || value.byteLength !== 20 || value.getUint8(0) !== 1) throw Error('Actualiza el firmware Bluetooth de la mochila.');
  return value;
}
export function encodeCommand(op, id, data = {}) {
  const v = new DataView(new ArrayBuffer(20));
  v.setUint8(0, 1); v.setUint8(1, op); v.setUint16(2, id, true);
  v.setUint32(4, Number(data.ticket) || 0, true); v.setUint32(8, Number(data.seq) || 0, true);
  v.setUint8(12, {both: 0, left: 1, right: 2}[data.target] ?? 0);
  v.setInt8(13, Number(data.direction) || 0); v.setFloat32(14, Number(data.massKg) || 0, true);
  return v;
}
export function decodeReply(value) {
  const v = packet(value);
  const code = v.getUint8(4);
  return {op: v.getUint8(1), id: v.getUint16(2, true), code,
    error: errors[code] || (code ? 'invalid_command' : null), ticket: v.getUint32(6, true), expectedTareRevision: v.getUint32(10, true)};
}
export function decodeStatus(value) {
  const v = packet(value);
  if (v.getUint8(1) !== 0x4d || v.getUint8(2) !== 2 || v.getUint8(3) !== 2) throw Error('El dispositivo no es una mochila compatible.');
  return {device: 'MandoESP32', protocol: 2, motors: 2, pwm: false, ready: v.getUint8(4) === 1,
    leftDirection: v.getInt8(5), rightDirection: v.getInt8(6), transport: 'ble'};
}
export function decodeWeight(value) {
  const v = packet(value), status = states[v.getUint8(1)];
  if (!status) throw Error('Lectura Bluetooth no válida.');
  const flags = v.getUint8(2), age = v.getUint32(16, true), kg = v.getFloat32(8, true), raw = v.getFloat32(12, true);
  return {status, calibrated: !!(flags & 1), tareReady: !!(flags & 2), tareInProgress: !!(flags & 4),
    tareRevision: v.getUint32(4, true), weightKg: status === 'ready' && (flags & 1) && Number.isFinite(kg) ? kg : null,
    rawCounts: Number.isFinite(raw) ? raw : null, sampleAgeMs: age === 0xffffffff ? null : age,
    lastError: errors[v.getUint8(3)] || null};
}
