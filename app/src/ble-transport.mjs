import {BLE, OPS, encodeCommand, decodeReply, decodeStatus, decodeWeight} from './ble-protocol.mjs';

const messages = {busy: 'El control está ocupado. Suelta y vuelve a intentar.', invalid_command: 'Orden rechazada. Suelta y vuelve a intentar.',
  sensor_unavailable: 'El HX711 no entrega lecturas recientes.', tare_required: 'Primero vacía la mochila y pon el peso a cero.',
  unstable: 'Espera a que el peso se estabilice.', tare_busy: 'Espera a que termine la puesta a cero.',
  invalid_mass: 'Introduce una masa conocida mayor que 0.01 kg y hasta 200 kg.', storage_error: 'No se pudo guardar la calibración.'};

// One GATT transaction at a time. Stop jumps ahead of reads and invalidates
// queued motor/acquire operations. There is never an automatic reconnect.
export class BleTransport {
  constructor(client, onDisconnect = () => {}, timeout = 1000, pickDevice = null) {
    this.client = client; this.onDisconnect = onDisconnect; this.timeout = timeout; this.pickDevice = pickDevice;
    this.deviceId = null; this.pending = null; this.queue = []; this.running = false;
    this.id = 0; this.generation = 0; this.motionGeneration = 0;
  }
  async connect() {
    if (this.deviceId) return;
    const generation = ++this.generation;
    await this.client.initialize({androidNeverForLocation: true});
    const device = this.pickDevice
      ? await this.pickDevice(this.client, BLE.service)
      : await this.client.requestDevice({services: [BLE.service]});
    this.deviceId = device.deviceId;
    try {
      await this.client.connect(device.deviceId, () => { if (generation === this.generation) this.lost(device.deviceId); }, {timeout: 10000});
      await this.client.startNotifications(device.deviceId, BLE.service, BLE.reply, value => {
        let reply; try { reply = decodeReply(value); } catch { return; }
        if (this.pending?.id === reply.id && this.pending.op === reply.op) this.pending.resolve(reply);
      });
      if (generation !== this.generation || !this.deviceId) throw Error('Conexión Bluetooth cancelada.');
    } catch (e) { await this.disconnect(); throw e; }
  }
  lost(deviceId) {
    if (this.deviceId !== deviceId) return;
    this.deviceId = null; ++this.generation; ++this.motionGeneration;
    this.pending?.reject(Error('Se perdió la conexión Bluetooth.'));
    for (const task of this.queue.splice(0)) task.reject(Error('Bluetooth desconectado.'));
    this.onDisconnect();
  }
  async disconnect() {
    const id = this.deviceId;
    if (!id) return;
    this.lost(id);
    try { await this.client.disconnect(id); } catch { /* watchdog stops offline */ }
  }
  request(path, data) {
    const stop = path === '/api/stop';
    if (stop) ++this.motionGeneration;
    const motionGeneration = this.motionGeneration, generation = this.generation;
    return new Promise((resolve, reject) => {
      const task = {path, data, resolve, reject, motionGeneration, generation};
      if (stop) this.queue.unshift(task);
      else if (path === '/api/motor') {
        const index = this.queue.findIndex(t => t.path === '/api/weight');
        if (index < 0) this.queue.push(task); else this.queue.splice(index, 0, task);
      } else this.queue.push(task);
      this.drain();
    });
  }
  async drain() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.queue.length) {
        const task = this.queue.shift();
        try {
          if (!this.deviceId || task.generation !== this.generation) throw Error('Conecta la mochila por Bluetooth.');
          if (['/api/acquire','/api/motor'].includes(task.path) && task.motionGeneration !== this.motionGeneration) throw Error('Movimiento cancelado.');
          task.resolve(await this.perform(task.path, task.data));
        } catch (error) { task.reject(error); }
      }
    } finally { this.running = false; }
  }
  async perform(path, data) {
    const id = this.deviceId;
    if (path === '/api/status') return decodeStatus(await this.client.read(id, BLE.service, BLE.status, {timeout: this.timeout}));
    if (path === '/api/weight') return decodeWeight(await this.client.read(id, BLE.service, BLE.weight, {timeout: this.timeout}));
    const op = {'/api/acquire': OPS.acquire, '/api/motor': OPS.motor, '/api/stop': OPS.stop,
      '/api/weight/tare': OPS.tare, '/api/weight/calibrate': OPS.calibrate}[path];
    if (!op) throw Error('Operación Bluetooth no disponible.');
    const commandId = this.id = this.id % 65535 + 1;
    let timer;
    const ack = new Promise((resolve, reject) => {
      this.pending = {id: commandId, op, resolve, reject};
      timer = setTimeout(() => reject(Error('La mochila no confirmó la orden Bluetooth.')), this.timeout);
    });
    // Attach rejection handling before the native write can complete/fail.
    const write = this.client.write(id, BLE.service, BLE.command, encodeCommand(op, commandId, data), {timeout: this.timeout});
    let reply;
    try { [, reply] = await Promise.all([write, ack]); }
    catch (error) { await this.disconnect(); throw error; }
    finally { clearTimeout(timer); this.pending = null; }
    if (reply.code) { const error = Error(messages[reply.error] || 'La mochila rechazó la solicitud.'); error.code = reply.error; error.status = 409; throw error; }
    if (op === OPS.acquire) return {ticket: String(reply.ticket), watchdogMs: 700};
    if (op === OPS.tare) return {status: 'taring', expectedTareRevision: reply.expectedTareRevision};
    if (op === OPS.calibrate) return decodeWeight(await this.client.read(id, BLE.service, BLE.weight, {timeout: this.timeout}));
    return {ok: true};
  }
}
