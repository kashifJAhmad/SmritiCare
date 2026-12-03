import { useRef, useState } from "react";
import { FileAudio2, ImageOff, RefreshCw } from "lucide-react";
import { api } from "../api/client";

interface MemoryMediaProps {
  title: string;
  url: string | null;
  kind: "image" | "audio";
  onRefresh: () => Promise<void>;
}

function resolveMediaUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    return api.assetUrl(value);
  } catch {
    return null;
  }
}

export function MemoryMedia({ title, url, kind, onRefresh }: MemoryMediaProps) {
  const mediaUrl = resolveMediaUrl(url);
  const hasRetried = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  async function refreshExpiredMedia() {
    if (refreshing) return;
    hasRetried.current = true;
    setRefreshing(true);
    setFailedUrl(null);
    try {
      await onRefresh();
    } catch {
      setFailedUrl(url);
    } finally {
      setRefreshing(false);
    }
  }

  function handleMediaError() {
    if (!hasRetried.current) {
      void refreshExpiredMedia();
      return;
    }
    setFailedUrl(url);
  }

  function handleMediaSuccess() {
    hasRetried.current = false;
    setFailedUrl(null);
  }

  if (!mediaUrl || failedUrl === url) {
    return (
      <div className="memory-media-fallback" role="status">
        {kind === "image" ? <ImageOff aria-hidden="true" /> : <FileAudio2 aria-hidden="true" />}
        <span>{refreshing ? "Refreshing secure media link…" : "This media could not be loaded."}</span>
        <button className="memory-media-retry" type="button" onClick={() => { hasRetried.current = false; setFailedUrl(null); void refreshExpiredMedia(); }} disabled={refreshing}>
          <RefreshCw aria-hidden="true" />{refreshing ? "Retrying…" : "Try again"}
        </button>
      </div>
    );
  }

  return kind === "image" ? (
    <img className="memory-media-image" src={mediaUrl} alt={`Saved memory: ${title}`} loading="lazy" onLoad={handleMediaSuccess} onError={handleMediaError} />
  ) : (
    <div className="memory-audio-block">
      <FileAudio2 aria-hidden="true" />
      <audio controls preload="none" src={mediaUrl} onCanPlay={handleMediaSuccess} onError={handleMediaError}>
        <a href={mediaUrl}>Listen to {title}</a>
      </audio>
    </div>
  );
}
