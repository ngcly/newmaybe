const getThemeColor = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export function setupGraphExport() {
  function serializeGraphSvg({ withBackground = false } = {}) {
    const graphEl = document.getElementById('graph');
    if (!graphEl) return '';
    const clonedSvg = graphEl.cloneNode(true) as SVGElement;
    const { width, height } = graphEl.getBoundingClientRect();
    clonedSvg.setAttribute('width', String(width));
    clonedSvg.setAttribute('height', String(height));
    clonedSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    // An external SVG has no access to the page stylesheet or its theme variables.
    const selector = 'g.node, line.link, circle, text';
    const copies = clonedSvg.querySelectorAll(selector);
    graphEl.querySelectorAll(selector).forEach((original, i) => {
      const style = getComputedStyle(original);
      const copy = copies[i];
      for (const key of [
        'opacity',
        'fill',
        'stroke',
        'stroke-width',
        'stroke-opacity',
        'vector-effect',
        'paint-order',
        'font-family',
        'font-size',
        'font-weight',
      ]) {
        copy.setAttribute(key, style.getPropertyValue(key));
      }
      copy.removeAttribute('tabindex');
      copy.removeAttribute('role');
    });
    clonedSvg.querySelectorAll('.edge-target,.node-target').forEach((el) => el.remove());

    if (withBackground) {
      const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bgRect.setAttribute('width', '100%');
      bgRect.setAttribute('height', '100%');
      bgRect.setAttribute('fill', getThemeColor('--paper'));
      clonedSvg.insertBefore(bgRect, clonedSvg.firstChild);
    }

    let source = new XMLSerializer().serializeToString(clonedSvg);
    if (!source.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
      source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (!source.match(/^<svg[^>]+xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/)) {
      source = source.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    }
    return source;
  }

  document.getElementById('btn-download-svg')?.addEventListener('click', () => {
    const source = serializeGraphSvg({ withBackground: true });
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newmaybe-mindmap-${Date.now()}.svg`;
    a.click();
  });

  document.getElementById('btn-download-png')?.addEventListener('click', () => {
    const source = serializeGraphSvg();

    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth * 2;
      canvas.height = image.naturalHeight * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }

      ctx.fillStyle = getThemeColor('--paper');
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(2, 2);
      ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight);

      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = `newmaybe-mindmap-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    };
    image.onerror = () => URL.revokeObjectURL(url);
    image.src = url;
  });
}
