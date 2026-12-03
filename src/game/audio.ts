import type { VehicleType } from '../types/game';

export class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private muted = false;
  private stepAccum = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.setupEngineNodes();
        this.setupHornNodes();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupEngineNodes(): void {
    if (!this.ctx) return;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 46;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 23;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.ctx.destination);

    this.engineOsc.start();
    this.engineSubOsc.start();
  }

  private setupHornNodes(): void {
    if (!this.ctx) return;
    this.hornGain = this.ctx.createGain();
    this.hornGain.gain.value = 0;

    this.hornOsc1 = this.ctx.createOscillator();
    this.hornOsc1.type = 'sawtooth';
    this.hornOsc1.frequency.value = 392; // G4

    this.hornOsc2 = this.ctx.createOscillator();
    this.hornOsc2.type = 'sawtooth';
    this.hornOsc2.frequency.value = 493.88; // B4 dual-tone Indian truck horn

    const hornFilter = this.ctx.createBiquadFilter();
    hornFilter.type = 'bandpass';
    hornFilter.frequency.value = 720;
    hornFilter.Q.value = 1.4;

    this.hornOsc1.connect(hornFilter);
    this.hornOsc2.connect(hornFilter);
    hornFilter.connect(this.hornGain);
    this.hornGain.connect(this.ctx.destination);

    this.hornOsc1.start();
    this.hornOsc2.start();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
    }
  }

  public updateEngine(
    active: boolean,
    speedRatio: number,
    throttle: number,
    hornActive: boolean,
    vehicleType: VehicleType = 'pickup',
  ): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    const rpm = Math.min(1, speedRatio * 0.78 + throttle * 0.35);
    if (vehicleType === 'tractor') {
      const freq = 27 + rpm * 34;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(125 + rpm * 240, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.048 + rpm * 0.045, now, 0.08);
    } else if (vehicleType === 'cargo_truck') {
      const freq = 34 + rpm * 48;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(140 + rpm * 310, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.045 + rpm * 0.042, now, 0.08);
    } else if (vehicleType === 'hatchback') {
      const freq = 56 + rpm * 98;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
      this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.05);
      this.engineFilter.frequency.setTargetAtTime(210 + rpm * 520, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.028 + rpm * 0.034, now, 0.08);
    } else if (vehicleType === 'suv') {
      const freq = 48 + rpm * 84;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.055);
      this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.055);
      this.engineFilter.frequency.setTargetAtTime(175 + rpm * 450, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.036 + rpm * 0.04, now, 0.08);
    } else {
      const freq = 44 + rpm * 74;
      this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
      this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(160 + rpm * 420, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.035 + rpm * 0.04, now, 0.08);
    }

    if (this.hornGain) {
      this.hornGain.gain.setTargetAtTime(hornActive ? 0.075 : 0, now, 0.02);
    }
  }

  public tickFootstep(dt: number, isMoving: boolean, isGrounded: boolean, sprinting: boolean): void {
    if (this.muted || !this.ctx || !isMoving || !isGrounded) {
      this.stepAccum = 0;
      return;
    }
    const interval = sprinting ? 0.32 : 0.46;
    this.stepAccum += dt;
    if (this.stepAccum >= interval) {
      this.stepAccum = 0;
      this.playTone(95 + Math.random() * 25, 0.045, 'triangle', 0.03);
    }
  }

  public playDoor(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(130, 0.08, 'sine', 0.08);
    setTimeout(() => this.playTone(92, 0.09, 'triangle', 0.07), 70);
  }

  public playCrateLoad(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(110, 0.11, 'triangle', 0.09);
    setTimeout(() => this.playTone(220, 0.12, 'sine', 0.06), 85);
  }

  public playRewardChime(): void {
    if (this.muted || !this.ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'sine', 0.08), idx * 80);
    });
  }

  public playRefuel(): void {
    if (this.muted || !this.ctx) return;
    this.playTone(310, 0.12, 'sine', 0.06);
    setTimeout(() => this.playTone(440, 0.16, 'sine', 0.06), 100);
  }

  private playTone(freq: number, duration: number, type: OscillatorType, volume: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.hornOsc1?.stop();
      this.hornOsc2?.stop();
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch {
      // Ignore cleanup errors on already closed AudioContext
    }
    this.ctx = null;
  }
}
