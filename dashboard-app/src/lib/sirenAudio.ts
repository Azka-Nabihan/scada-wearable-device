/**
 * Synthesizer Web Audio API untuk sirene darurat PASS (800 Hz / 1200 Hz sweep).
 */
export class SirenSynthesizer {
  private audioCtx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private intervalId: number | null = null;
  private freqToggle = false;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
  }

  start(): void {
    if (this.intervalId !== null) return;
    this.unlock();
    if (!this.audioCtx) return;

    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(800, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.18, this.audioCtx.currentTime);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();

      this.osc = osc;
      this.gain = gain;
      this.intervalId = window.setInterval(() => {
        if (!this.osc || !this.audioCtx) return;
        this.freqToggle = !this.freqToggle;
        const targetFreq = this.freqToggle ? 1200 : 800;
        this.osc.frequency.cancelScheduledValues(this.audioCtx.currentTime);
        this.osc.frequency.linearRampToValueAtTime(targetFreq, this.audioCtx.currentTime + 0.15);
      }, 250);
    } catch (err) {
      console.warn('Gagal memulai sirene audio:', err);
    }
  }

  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.osc) {
      try {
        this.osc.stop();
        this.osc.disconnect();
      } catch {
        // Ignore already stopped oscillator
      }
      this.osc = null;
    }
    if (this.gain) {
      try {
        this.gain.disconnect();
      } catch {
        // Ignore
      }
      this.gain = null;
    }
  }
}
