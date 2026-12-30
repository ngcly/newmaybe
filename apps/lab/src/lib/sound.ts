// The existing rain, wind and bowl voices share one gesture-created graph per page.
export type Preset = 'sit' | 'write';
export type Layer = 'rain' | 'wind';
export function volumeOf(s: string | null) {
  return s && /^\d{1,3}$/.test(s) && +s <= 100 ? +s : 50;
}
const overtones = [146.8, 220, 293.7, 440, 587.3, 734, 880];
export class Mixer {
  readonly layers = new Map<Layer, () => void>();
  readonly strikes = new Set<() => void>();
  readonly master: GainNode;
  private readonly channels: Record<Layer | 'bowl', GainNode>;
  constructor(
    readonly ctx: AudioContext,
    volume: number,
    preset: Preset,
  ) {
    this.master = ctx.createGain();
    this.master.gain.value = volume / 100;
    this.master.connect(ctx.destination);
    const channel = () => {
      const node = ctx.createGain();
      node.connect(this.master);
      return node;
    };
    this.channels = { rain: channel(), wind: channel(), bowl: channel() };
    this.mix(preset);
  }
  mix(preset: Preset) {
    const soft = preset === 'write';
    const { rain, wind, bowl } = this.channels;
    rain.gain.setTargetAtTime(soft ? 0.1 : 0.15, this.ctx.currentTime, 0.018);
    wind.gain.setTargetAtTime(soft ? 0.11 : 0.18, this.ctx.currentTime, 0.018);
    bowl.gain.value = soft ? 0.21 : 0.36;
  }
  toggle(layer: Layer) {
    const old = this.layers.get(layer);
    if (old) {
      old();
      this.layers.delete(layer);
      return;
    }
    const ctx = this.ctx;
    const wind = layer === 'wind';
    const source = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = wind ? 750 : 620;
    filter.Q.value = wind ? 2 : 1;
    source.connect(filter).connect(this.channels[layer]);
    source.start();
    const osc = wind ? ctx.createOscillator() : undefined;
    if (osc) {
      const level = ctx.createGain();
      level.gain.value = 350;
      osc.frequency.value = 0.08;
      osc.connect(level).connect(filter.frequency);
      osc.start();
    }
    this.layers.set(layer, () => {
      source.stop();
      osc?.stop();
      filter.disconnect();
    });
  }
  strike(ended: () => void) {
    const ctx = this.ctx,
      now = ctx.currentTime;
    if (this.strikes.size >= 3) this.strikes.values().next().value?.();
    const envelope = ctx.createGain();
    envelope.connect(this.channels.bowl);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(1, now + 0.05);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 12);
    const nodes = overtones.map((freq, i) => {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain();
      const duration = 12 / (i * 0.5 + 1);
      osc.frequency.value = freq + (Math.random() - 0.5) * 1.5;
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(i === 0 ? 1 : 0.8 / (i + 1), now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain).connect(envelope);
      osc.start(now);
      osc.stop(now + duration);
      return osc;
    });
    const release = () => {
      this.strikes.delete(release);
      const at = ctx.currentTime,
        value = envelope.gain.value;
      envelope.gain.cancelScheduledValues(at);
      envelope.gain.setValueAtTime(value, at);
      envelope.gain.linearRampToValueAtTime(0, at + 0.025);
      for (const osc of nodes) osc.stop(at + 0.03);
    };
    this.strikes.add(release);
    nodes[0].onended = () => {
      envelope.disconnect();
      if (this.strikes.delete(release)) ended();
    };
  }
  dispose(immediate = false) {
    const { ctx, master } = this;
    ctx.onstatechange = null;
    this.strikes.clear();
    this.layers.clear();
    if (ctx.state === 'closed') return;
    const close = () => {
      master.disconnect();
      void ctx.close().catch(() => {});
    };
    if (immediate || ctx.state !== 'running') close();
    else {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
      window.setTimeout(close, 40);
    }
  }
}
