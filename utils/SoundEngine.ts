
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private tunnelGain: GainNode | null = null;
  private tunnelFilter: BiquadFilterNode | null = null;

  start() {
    if (this.ctx && this.ctx.state === 'running') return;

    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AudioContext();
    
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);
    
    // Ramp up volume gracefully
    this.masterGain.gain.linearRampToValueAtTime(0.4, this.ctx.currentTime + 4.0);

    // 1. Deep Drones (Sine Waves)
    // Frequencies chosen to create a slight binaural beat/dissonance
    this.createOsc(55, 'sine', 0.3); 
    this.createOsc(58, 'sine', 0.3); 
    this.createOsc(110, 'sine', 0.05); // Octave up harmonic

    // 2. Space Wind (Pink Noise)
    const bufferSize = this.ctx.sampleRate * 2; // 2 seconds buffer
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    // Generate Pink Noise (Paul Kellett's method)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        data[i] *= 0.11; 
        b6 = white * 0.115926;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = buffer;
    noiseSrc.loop = true;
    
    // Lowpass Filter for the noise to make it sound like a distant rumble/wind
    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 150;
    noiseFilter.Q.value = 1;
    
    // LFO to slowly modulate the wind frequency (howling effect)
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.05; // Very slow cycle (20s)
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 100; // Modulate filter freq by +/- 100Hz
    
    lfo.connect(lfoGain);
    lfoGain.connect(noiseFilter.frequency);
    lfo.start();

    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(this.masterGain);
    noiseSrc.start();
    
    this.nodes.push(noiseSrc, noiseFilter, lfo, lfoGain);

    // 3. Tunnel Atmosphere (Swirling Hum)
    this.tunnelGain = this.ctx.createGain();
    this.tunnelGain.gain.value = 0;
    this.tunnelGain.connect(this.masterGain);

    this.tunnelFilter = this.ctx.createBiquadFilter();
    this.tunnelFilter.type = 'bandpass';
    this.tunnelFilter.frequency.value = 400;
    this.tunnelFilter.Q.value = 10;
    this.tunnelFilter.connect(this.tunnelGain);

    const tunnelOsc = this.ctx.createOscillator();
    tunnelOsc.type = 'sawtooth';
    tunnelOsc.frequency.value = 40; // Low hum
    tunnelOsc.connect(this.tunnelFilter);
    tunnelOsc.start();

    const tunnelLfo = this.ctx.createOscillator();
    tunnelLfo.type = 'sine';
    tunnelLfo.frequency.value = 0.2; // Swirling speed
    const tunnelLfoGain = this.ctx.createGain();
    tunnelLfoGain.gain.value = 300;
    tunnelLfo.connect(tunnelLfoGain);
    tunnelLfoGain.connect(this.tunnelFilter.frequency);
    tunnelLfo.start();

    this.nodes.push(this.tunnelGain, this.tunnelFilter, tunnelOsc, tunnelLfo, tunnelLfoGain);
  }

  setTunnelMode(active: boolean) {
    if (!this.ctx || !this.tunnelGain) return;
    const ct = this.ctx.currentTime;
    this.tunnelGain.gain.cancelScheduledValues(ct);
    this.tunnelGain.gain.setTargetAtTime(active ? 0.6 : 0, ct, 0.5);
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  createOsc(freq: number, type: OscillatorType, vol: number) {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      this.nodes.push(osc, gain);
  }

  stop() {
    if (this.ctx && this.masterGain) {
        const ct = this.ctx.currentTime;
        // Cancel any future ramps
        this.masterGain.gain.cancelScheduledValues(ct);
        // Set current value to prevent popping
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, ct);
        // Ramp down
        this.masterGain.gain.exponentialRampToValueAtTime(0.001, ct + 2.0);
        
        setTimeout(() => {
            this.nodes.forEach(n => {
                try { (n as any).stop?.(); } catch(e){}
                try { n.disconnect(); } catch(e){}
            });
            this.nodes = [];
            this.ctx?.close();
            this.ctx = null;
            this.masterGain = null;
        }, 2000);
    }
  }
}
