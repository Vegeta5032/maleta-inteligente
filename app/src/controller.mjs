// One request in flight. A released gesture can never schedule another heartbeat.
export class MotorController {
  constructor(request, onChange = () => {}, interval = 150) {
    this.request = request; this.onChange = onChange; this.interval = interval;
    this.connected = false; this.generation = 0; this.direction = 0; this.target = 'both';
    this.ticket = ''; this.seq = 0; this.timer = null; this.busy = false;
  }
  emit(message) { this.onChange({connected: this.connected, direction: this.direction, target: this.target, message}); }
  async connect() {
    if (this.busy) return;
    this.busy = true;
    const generation = ++this.generation;
    try {
      const status = await this.request('/api/status');
      if (status.device !== 'MandoESP32' || status.protocol !== 2 || status.motors !== 2 || status.pwm !== false || !status.ready) throw Error('Actualiza el programa de la mochila a la versión de dos motores');
      if (generation !== this.generation) return;
      this.connected = true; this.emit('Mochila conectada. Mantén pulsado para mover.');
    } catch (e) { if (generation === this.generation) { this.connected = false; this.emit(e.message); } }
    finally { this.busy = false; }
  }
  async hold(direction) {
    if (!this.connected || this.busy || this.direction || ![-1, 1].includes(direction)) return;
    const generation = ++this.generation;
    this.direction = direction; this.busy = true; this.emit('Solicitando control…');
    try {
      const lease = await this.request('/api/acquire', {});
      if (generation !== this.generation) { await this.request('/api/stop', {}); return; }
      this.ticket = lease.ticket; this.seq = 0;
      await this.pulse(generation);
    } catch (e) { if (generation === this.generation) await this.fail(e); }
    finally { this.busy = false; }
  }
  async pulse(generation) {
    if (generation !== this.generation || !this.direction) return;
    await this.request('/api/motor', {ticket: this.ticket, seq: ++this.seq, direction: this.direction, target: this.target});
    if (generation !== this.generation || !this.direction) return;
    this.emit((this.target === 'both' ? 'Ambos motores' : this.target === 'left' ? 'Motor izquierdo' : 'Motor derecho') + (this.direction === 1 ? ' en avance' : ' en reversa'));
    this.timer = setTimeout(async () => {
      try { await this.pulse(generation); }
      catch (e) { if (generation === this.generation) await this.fail(e); }
    }, this.interval);
  }
  async stop(message = 'Motores detenidos') {
    ++this.generation; clearTimeout(this.timer); this.timer = null;
    this.direction = 0; this.ticket = ''; this.emit(message);
    try { await this.request('/api/stop', {}); }
    catch { this.connected = false; this.emit('Sin conexión. La mochila ordenará detener ambos motores por tiempo de espera.'); }
  }
  async fail(error) {
    await this.stop(); this.connected = false; this.emit('Control interrumpido: ' + error.message);
  }
  setTarget(target) {
    if (this.direction || this.busy || !['both', 'left', 'right'].includes(target)) return false;
    this.target = target; this.emit(); return true;
  }
}
