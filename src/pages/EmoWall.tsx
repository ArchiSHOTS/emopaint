import { useEffect, useRef, useState } from 'react';
import { getWallImagesShuffled } from '../lib/emowallDb';

export function EmoWall() {
  const [urls, setUrls] = useState<string[] | null>(null);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = [];

    void (async () => {
      try {
        const blobs = await getWallImagesShuffled();
        if (cancelled) return;
        const next = blobs.map((b) => URL.createObjectURL(b));
        urlsRef.current = next;
        setUrls(next);
      } catch {
        if (!cancelled) setUrls([]);
      }
    })();

    return () => {
      cancelled = true;
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      urlsRef.current = [];
    };
  }, []);

  if (urls === null) {
    return <div className="emowall-page emowall-page--busy" aria-busy="true" />;
  }

  if (urls.length === 0) {
    return <div className="emowall-page emowall-page--empty" />;
  }

  return (
    <div className="emowall-page">
      <div className="emowall-grid">
        {urls.map((src) => (
          <div key={src} className="emowall-cell">
            <img src={src} alt="" className="emowall-img" loading="lazy" decoding="async" />
          </div>
        ))}
      </div>
    </div>
  );
}
