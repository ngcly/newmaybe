import { useEffect, useRef, useState } from 'react';
import { CARD_THEMES } from '@newmaybe/design-tokens';
import { ArrowUpRight, Download } from 'lucide-react';
import type { Palette, Print } from '../types';
import { transfer } from '../lib/tools';

function draw(canvas: HTMLCanvasElement, print: Print) {
  const c = canvas.getContext('2d')!;
  const poster = print.kind === 'poster';
  const w = (canvas.width = poster ? 1080 : 1600);
  const h = (canvas.height = poster ? 1920 : 1000);
  const colors = CARD_THEMES[print.theme];
  c.fillStyle = colors.bg;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = colors.line;
  c.lineWidth = 2;
  c.strokeRect(38, 38, w - 76, h - 76);
  c.fillStyle = colors.accent;
  c.fillRect(w / 2 - 38, poster ? 200 : 124, 76, 3);
  c.fillRect(w / 2 - 38, h - (poster ? 200 : 124), 76, 3);
  c.fillStyle = colors.text;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = poster ? 92 : 84;
  let lines: string[] = [];
  for (; size >= 30; size -= 2) {
    c.font = size + 'px ' + getComputedStyle(document.body).fontFamily;
    lines = [];
    for (const paragraph of print.text.split('\n')) {
      let line = '';
      for (const char of paragraph) {
        if (c.measureText(line + char).width > w * 0.76) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
      lines.push(line);
    }
    if (lines.length * size * 1.7 <= h * 0.68) break;
  }
  if (size < 30) return false;
  lines.forEach((line, i) =>
    c.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.7),
  );
  return true;
}
const themes: Record<Palette, string> = {
  paper: '素纸',
  bamboo: '竹青',
  dark: '墨夜',
  ochre: '赭石',
};
export default function PrintPreview({ print, edit }: { print: Print; edit: (p: Print) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    let disposed = false;
    const canvas = ref.current!;
    const font = getComputedStyle(document.body).fontFamily;
    const paint = () => {
      if (disposed) return;
      const fits = draw(canvas, print);
      setOverflow(!fits);
      setReady(fits && !!print.text.trim());
    };
    document.fonts.load('48px ' + font, print.text).then(paint, paint);
    return () => {
      disposed = true;
    };
  }, [print]);
  const poster = print.kind === 'poster';
  const label = poster ? '海报' : '卡片';
  return (
    <section className="print-block" aria-label={label + '预览'}>
      <div className="print-stage">
        <canvas className={print.kind} ref={ref} role="img" aria-label={print.text || '空白预览'} />
      </div>
      <div className="print-edit">
        {print.options && print.options.length > 1 && (
          <div className="row">
            {print.options.map((text, i) => (
              <button
                key={i}
                aria-pressed={text === print.text}
                onClick={() => edit({ ...print, text })}
              >
                方案{'一二三'[i]}
              </button>
            ))}
          </div>
        )}
        <textarea
          aria-label={label + '文字'}
          rows={3}
          value={print.text}
          onChange={(e) => edit({ ...print, text: e.target.value })}
        />
        {overflow && <p role="alert">文字过长，请精简后下载，或带到工坊分段排版。</p>}
        <div className="row">
          {(Object.keys(themes) as Palette[]).map((theme) => (
            <button
              key={theme}
              aria-pressed={theme === print.theme}
              onClick={() => edit({ ...print, theme })}
            >
              {themes[theme]}
            </button>
          ))}
        </div>
        <div className="row">
          <button onClick={() => edit({ ...print, kind: poster ? 'card' : 'poster' })}>
            {poster ? '换横版卡片' : '换竖版海报'}
          </button>
          <button
            disabled={!ready}
            onClick={() => {
              const link = document.createElement('a');
              link.download = label + '.png';
              link.href = ref.current!.toDataURL('image/png');
              link.click();
            }}
          >
            <Download />
            下载 PNG
          </button>
          {print.text.trim() && (
            <a
              target="_blank"
              rel="noreferrer"
              href={transfer(print.kind, print.text, print.theme)}
            >
              工坊精修
              <ArrowUpRight />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
