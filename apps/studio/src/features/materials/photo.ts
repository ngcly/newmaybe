import { useEffect, useState } from 'react';
import { picture } from '../../lib/storage';
import { dataUrl } from '../../lib/material';

export function usePhoto(id?: string) {
  const [state, set] = useState<{ id: string; img?: HTMLImageElement }>();
  useEffect(() => {
    if (!id) return;
    let live = true;
    async function load(key: string) {
      const blob = await picture(key);
      if (!blob) throw Error();
      const img = new Image();
      img.src = await dataUrl(blob);
      await img.decode();
      if (live) set({ id: key, img });
    }
    void load(id).catch(() => {
      if (live) set({ id });
    });
    return () => {
      live = false;
    };
  }, [id]);
  return !id ? undefined : state?.id === id ? (state.img ?? null) : undefined;
}
