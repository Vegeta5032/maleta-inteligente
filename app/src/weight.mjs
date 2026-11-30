export function weightView(sample) {
  const status = sample?.status;
  if (status === 'ready' && sample.calibrated === true && typeof sample.weightKg === 'number' && Number.isFinite(sample.weightKg)) {
    const value = Math.abs(sample.weightKg) < 0.005 ? 0 : sample.weightKg;
    return {value: value.toLocaleString('es-MX', {minimumFractionDigits: 2, maximumFractionDigits: 2}), label: 'Peso en tiempo real', state: 'ready'};
  }
  const labels = {disconnected: 'Sensor sin conexión', uncalibrated: 'Calibra la báscula para ver el peso', stale: 'Lectura no disponible', taring: 'Ajustando el cero…', unsupported: 'Actualiza el programa de tu mochila'};
  return {value: '—', label: labels[status] || 'Conecta tu mochila para ver el peso', state: labels[status] ? status : 'offline'};
}

// One sensor request at a time. Old responses cannot leak across reconnect/demo.
export class WeightMonitor {
  constructor(request, onSample, interval = 1000) {
    this.request = request; this.onSample = onSample; this.interval = interval;
    this.active = false; this.generation = 0; this.inFlight = false; this.timer = null;
  }
  start() {
    if (this.active) return;
    this.active = true; ++this.generation; this.poll();
  }
  stop() {
    this.active = false; ++this.generation; clearTimeout(this.timer); this.timer = null;
  }
  refresh() {
    clearTimeout(this.timer); this.timer = null;
    if (this.active && !this.inFlight) this.poll();
  }
  async poll() {
    if (!this.active || this.inFlight) return;
    const generation = this.generation; this.inFlight = true;
    try {
      const sample = await this.request('/api/weight');
      if (this.active && generation === this.generation) this.onSample(sample);
    } catch (error) {
      if (this.active && generation === this.generation) this.onSample({status: error.status === 404 ? 'unsupported' : 'stale', weightKg: null, calibrated: false});
    } finally {
      this.inFlight = false;
      if (this.active) this.timer = setTimeout(() => this.poll(), generation === this.generation ? this.interval : 0);
    }
  }
}
