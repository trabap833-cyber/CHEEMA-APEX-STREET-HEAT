import { VehicleType } from '../types/game';

/**
 * Procedural Web Audio synthesizer for vehicle engine RPM across Superbikes,
 * Sports/Hyper Cars, Jeeps/SUVs, and Dala/Pickup trucks, plus nitro turbo boost,
 * tire drift screech, and collision impacts. Zero external audio assets required.
 */
export class RaceSfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private initialized = false;
  private muted = false;
  private vehicleType: VehicleType = 'car';

  init(vehicleType: VehicleType): void {
    this.vehicleType = vehicleType;
  }

  private ensureContext(): void {
    if (this.initialized) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.28;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine dual oscillator + lowpass filter
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      filter.Q.value = 2.2;

      const eGain = ctx.createGain();
      eGain.gain.value = 0.0;

      const isBike = this.vehicleType === 'bike';
      const isHeavy = this.vehicleType === 'suv' || this.vehicleType === 'pickup';

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = isBike ? 95 : isHeavy ? 38 : 55;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = isBike ? 190 : isHeavy ? 76 : 110;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(eGain);
      eGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = filter;
      this.engineGain = eGain;

      // Tire screech noise generator
      const bufferSize = ctx.sampleRate * 1.5;
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1450;
      band.Q.value = 4.5;

      const tGain = ctx.createGain();
      tGain.gain.value = 0;

      noise.connect(band);
      band.connect(tGain);
      tGain.connect(master);
      noise.start();
      this.tireGain = tGain;

      this.initialized = true;
    } catch {
      // Audio context blocked or unavailable
    }
  }

  resume(): void {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.04);
    }
  }

  update(
    rpmRatio: number,
    speedRatio: number,
    isDrifting: boolean,
    isBoosting: boolean,
    paused: boolean
  ): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineGain ||
      !this.engineFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const isBike = this.vehicleType === 'bike';
    const isHeavy = this.vehicleType === 'suv' || this.vehicleType === 'pickup';
    const baseHz = isBike ? 88 : isHeavy ? 36 : 48;
    const spanHz = isBike ? 260 : isHeavy ? 96 : 128;
    const freq = baseHz + rpmRatio * spanHz + (isBoosting ? 26 : 0);

    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(freq * (isBike ? 2.0 : isHeavy ? 1.25 : 1.5), now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(
      (isHeavy ? 210 : 260) + rpmRatio * (isBike ? 2200 : isHeavy ? 850 : 1200) + (isBoosting ? 550 : 0),
      now,
      0.05
    );
    this.engineGain.gain.setTargetAtTime(0.14 + speedRatio * 0.14 + (isBoosting ? 0.04 : 0), now, 0.05);

    if (this.tireGain) {
      const screech = isDrifting && speedRatio > 0.2 ? 0.09 : 0;
      this.tireGain.gain.setTargetAtTime(screech, now, 0.05);
    }
  }

  triggerImpact(intensity = 1): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    gain.gain.setValueAtTime(Math.min(0.45, 0.25 * intensity), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.initialized = false;
    this.ctx = null;
  }
}
