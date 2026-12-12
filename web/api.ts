import type { ListingDetails } from './types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const getCache = new Map<string, { data: unknown; ts: number }>();

export function peekCache<T>(path: string): T | null {
  const hit = getCache.get(path);
  return hit ? (hit.data as T) : null;
}

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    if (key.startsWith(prefix)) getCache.delete(key);
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api' + path, { signal, credentials: 'same-origin' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error || 'Request failed.');
  getCache.set(path, { data, ts: Date.now() });
  return data as T;
}

export async function apiPost<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api' + path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error || 'Request failed.');
  return data as T;
}

export function parseDetails(raw: string | null): ListingDetails | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ListingDetails;
  } catch {
    return null;
  }
}

export function formatRelativeTime(unixSeconds: number): string {
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSeconds);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function formatExactTime(unixSeconds: number | null): string {
  if (!unixSeconds) return 'Pending';
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function readScreenshotFile(file: File): Promise<{ dataUrl: string; width: number; height: number; bytes: number }> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Upload a still PNG, JPEG, or WebP screenshot.');
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Screenshot must be at most 2 MiB.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
  const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not decode image dimensions.'));
    img.src = dataUrl;
  });
  if (dims.width < 320 || dims.height < 180) {
    throw new Error(`Screenshot is ${dims.width}×${dims.height}px. Minimum required is 320×180px.`);
  }
  return { dataUrl, width: dims.width, height: dims.height, bytes: file.size };
}
