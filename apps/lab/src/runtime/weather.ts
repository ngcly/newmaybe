import { Mixer, volumeOf, type Layer, type Preset } from '../lib/sound';
import { el } from './transfer';
const key = 'newmaybe.lab.volume';
export function sound(preset: Preset, onStop: () => void = () => {}) {
  const volume = el<HTMLInputElement>('volumeSlider'),
    setting = el<HTMLSelectElement>('preset');
  const tip = el('soundTip'),
    stop = el('stopSound'),
    forward = el<HTMLAnchorElement>('forward-sound');
  const buttons = { rain: el('rainBtn'), wind: el('windBtn') };
  let current: Mixer | undefined;
  let opening = false;
  try {
    volume.value = String(volumeOf(localStorage.getItem(key)));
  } catch {
    /* memory only */
  }
  function show(message = '') {
    const names = [];
    for (const name of ['rain', 'wind'] as const) {
      const active = !!current?.layers.has(name);
      buttons[name].setAttribute('aria-pressed', String(active));
      if (active) names.push(buttons[name].textContent);
    }
    const count = current?.strikes.size ?? 0;
    if (count) names.push('磬声 × ' + count);
    stop.dataset.voices = String(count);
    if (document.getElementById('editor')) stop.hidden = !(opening || names.length);
    tip.textContent =
      message ||
      (opening
        ? '正在开启…'
        : names.length
          ? (+volume.value ? '正在听' : '已静音') + ' · ' + names.join('、')
          : '静音');
    el('volumeValue').textContent = volume.value + '%';
  }
  function halt(message = '', immediate = false) {
    const old = current;
    current = undefined;
    opening = false;
    old?.dispose(immediate);
    show(message);
    onStop();
  }
  const running = (ctx: AudioContext) => ctx.state === 'running';
  async function play(start: (m: Mixer) => void) {
    if (opening || document.hidden) return;
    let m = current;
    try {
      if (!m) {
        const C = window.AudioContext || window.webkitAudioContext;
        const ctx = new C();
        try {
          m = new Mixer(ctx, +volume.value, preset);
        } catch (e) {
          void ctx.close().catch(() => {});
          throw e;
        }
        current = m;
        ctx.onstatechange = () => {
          if (current === m && !opening && ctx.state !== 'running')
            halt('声音已中断，请重新开启。', true);
        };
      }
      if (!running(m.ctx)) {
        opening = true;
        show();
        await m.ctx.resume();
        if (current !== m) return;
        opening = false;
        if (!running(m.ctx) || document.hidden) throw Error();
      }
      start(m);
      show();
    } catch {
      if (m === current) halt('声音未开启，可以继续使用页面。', true);
    }
  }
  function select() {
    setting.value = preset;
    current?.mix(preset);
    if (forward)
      forward.href =
        (document.getElementById('editor') ? '/audio-zen/' : '/zen-writer/') + '?preset=' + preset;
  }
  select();
  show();
  setting.onchange = () => {
    preset = setting.value === 'write' ? 'write' : 'sit';
    select();
  };
  volume.oninput = () => {
    if (current) current.master.gain.value = +volume.value / 100;
    try {
      localStorage.setItem(key, volume.value);
    } catch {
      /* memory only */
    }
    show();
  };
  for (const name of Object.keys(buttons) as Layer[])
    buttons[name].onclick = () => void play((m) => m.toggle(name));
  stop.onclick = () => halt();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) halt();
  });
  window.addEventListener('pagehide', () => halt('', true));
  for (const a of document.querySelectorAll('a[href]')) a.addEventListener('click', () => halt());
  return {
    halt,
    strike(ended: () => void) {
      if (opening || document.hidden) {
        ended();
        return;
      }
      if (!+volume.value) {
        show('音量为零');
        ended();
        return;
      }
      void play((m) =>
        m.strike(() => {
          if (m === current) {
            show();
            ended();
          }
        }),
      );
    },
  };
}
