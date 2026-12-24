import { useEffect, useState } from 'react';
import { listClips, onClipsChanged, type ClipMeta } from './clipStore';

export function useClips() {
  const [clips, setClips] = useState<ClipMeta[]>([]);

  useEffect(() => {
    let latest = 0;
    const refresh = () => {
      const request = ++latest;
      void listClips().then((result) => {
        if (request === latest) setClips(result);
      });
    };
    refresh();
    const unsubscribe = onClipsChanged(refresh);
    return () => {
      latest++;
      unsubscribe();
    };
  }, []);

  return clips;
}
