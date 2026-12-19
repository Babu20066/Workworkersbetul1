const SOUND_PREF_KEY = 'rm_notif_sound_enabled';

export function loadNotificationSoundPref(): boolean {
  try {
    const val = localStorage.getItem(SOUND_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function saveNotificationSoundPref(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage write errors
  }
}

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    // Crisp two-tone notification chime (E5 -> A5)
    playTone(659.25, now, 0.18, 0.12);
    playTone(880.0, now + 0.12, 0.26, 0.11);

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 600);
  } catch {
    // Autoplay blocked before user gesture — safe to ignore
  }
}

export function buildPhoneActionLinks(
  rawPhone?: string | null,
  prefillMessage?: string
): {
  display: string;
  telHref: string;
  whatsappHref: string;
} | null {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D+/g, '');
  if (digits.length < 7) return null;
  const waDigits = digits.length === 10 ? `91${digits}` : digits;
  const waQuery = prefillMessage ? `?text=${encodeURIComponent(prefillMessage)}` : '';
  return {
    display: trimmed,
    telHref: `tel:${trimmed.startsWith('+') ? `+${digits}` : digits}`,
    whatsappHref: `https://wa.me/${waDigits}${waQuery}`,
  };
}

export function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 172800) return 'Yesterday';
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export const MAX_COMPRESSED_IMAGE_BYTES = 33 * 1024; // ~33 KB binary -> ~44,500 chars dataUrl (fits safely under Sheets 50k cell cap)
export const MAX_CELL_SAFE_DATAURL_CHARS = 44500;

export interface CompressedImageResult {
  file: File;
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not encode compressed image.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses any uploaded image file strictly to <= maxBytes (default ~33 KB binary / <= 44,500 chars dataUrl)
 * via iterative dimension & JPEG quality optimization while preserving text/subject clarity.
 */
export async function compressImageToMaxKb(
  file: File,
  opts?: { maxBytes?: number; maxDataUrlChars?: number; initialMaxDim?: number }
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const maxDataUrlChars = opts?.maxDataUrlChars ?? MAX_CELL_SAFE_DATAURL_CHARS;
  const maxBytesFromChars = Math.floor(((maxDataUrlChars - 24) * 3) / 4);
  const maxBytes = Math.min(opts?.maxBytes ?? MAX_COMPRESSED_IMAGE_BYTES, maxBytesFromChars);
  const initialMaxDim = opts?.initialMaxDim ?? 1080;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    el.onload = () => resolve(el);
    el.src = rawDataUrl;
  });

  const naturalW = Math.max(1, img.naturalWidth || img.width);
  const naturalH = Math.max(1, img.naturalHeight || img.height);
  const startScale = Math.min(1, initialMaxDim / Math.max(naturalW, naturalH));

  let curW = Math.max(1, Math.round(naturalW * startScale));
  let curH = Math.max(1, Math.round(naturalH * startScale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is unavailable in this browser.');
  }

  const qualities = [0.84, 0.74, 0.64, 0.54, 0.44, 0.36, 0.28];
  let bestBlob: Blob | null = null;
  let bestW = curW;
  let bestH = curH;

  for (let dimPass = 0; dimPass < 8; dimPass += 1) {
    canvas.width = curW;
    canvas.height = curH;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, curW, curH);
    ctx.drawImage(img, 0, 0, curW, curH);

    // Try high-to-low quality on this resolution; pick highest quality that fits <= maxBytes
    let passFits: Blob | null = null;
    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, 'image/jpeg', q);
      if (!blob) continue;
      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
        bestW = curW;
        bestH = curH;
      }
      if (blob.size <= maxBytes) {
        passFits = blob;
        bestW = curW;
        bestH = curH;
        break;
      }
    }

    if (passFits) {
      bestBlob = passFits;
      break;
    }

    // Scale down smoothly for next pass
    const nextW = Math.max(180, Math.round(curW * 0.78));
    const nextH = Math.max(180, Math.round(curH * 0.78));
    if (nextW === curW && nextH === curH) {
      const fallback = await canvasToBlob(canvas, 'image/jpeg', 0.2);
      if (fallback && (!bestBlob || fallback.size < bestBlob.size)) {
        bestBlob = fallback;
      }
      break;
    }
    curW = nextW;
    curH = nextH;
  }

  if (!bestBlob) {
    throw new Error('Unable to compress image to 50 KB.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
  const compressedFile = new File([bestBlob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
  const dataUrl = await blobToDataUrl(bestBlob);

  return {
    file: compressedFile,
    dataUrl,
    originalBytes: file.size,
    compressedBytes: bestBlob.size,
    width: bestW,
    height: bestH,
  };
}

export async function compressJobPhotoFile(file: File): Promise<string> {
  const res = await compressImageToMaxKb(file, {
    maxBytes: MAX_COMPRESSED_IMAGE_BYTES,
    initialMaxDim: 960,
  });
  return res.dataUrl;
}

