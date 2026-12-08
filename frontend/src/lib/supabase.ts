import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
export const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '').replace(/\/+$/, '');

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const isFastApiConfigured = Boolean(API_BASE_URL);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: true,
      },
    })
  : null;

// Keep FastAPI JWT Bearer token strictly in memory (never localStorage/sessionStorage)
let inMemoryAccessToken: string | null = null;

export function setApiAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getApiAccessToken(): string | null {
  return inMemoryAccessToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (!isFastApiConfigured) {
    throw new Error('FastAPI backend URL (VITE_API_BASE_URL) is not configured.');
  }
  const headers = new Headers(options.headers || {});
  if (inMemoryAccessToken) {
    headers.set('Authorization', `Bearer ${inMemoryAccessToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ detail: `Request failed (${res.status})` }));
    throw new Error(errBody.detail || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024;

export function validateReceiptFile(file: File): void {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Only JPEG, PNG, or WebP receipt images are allowed.');
  }
  if (file.size === 0 || file.size > MAX_RECEIPT_SIZE_BYTES) {
    throw new Error('Receipt bill photo must be under 5 MB.');
  }
}

export function isSafeHttpOrBlobUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function isSafeLogoUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 350000;
  }
  return isSafeHttpOrBlobUrl(trimmed);
}

/**
 * Validates a custom school logo (raster JPEG/PNG/WebP only to avoid SVG script risks),
 * resizes it cleanly to <= 256x256, and uploads to Supabase Storage when configured
 * or returns a compact PNG data URL for instant Firestore / preview persistence.
 */
export async function uploadBrandingLogo(file: File): Promise<string> {
  validateReceiptFile(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read logo image.'));
      el.src = objectUrl;
    });

    const maxDim = 256;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported.');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 0.92)
    );
    if (!blob) throw new Error('Failed to process logo image.');

    if (supabase) {
      const filePath = `branding/logo-${crypto.randomUUID()}.png`;
      const { error } = await supabase.storage.from('receipts').upload(filePath, blob, {
        contentType: 'image/png',
        upsert: false,
      });
      if (!error) {
        const { data } = supabase.storage.from('receipts').getPublicUrl(filePath);
        return data.publicUrl;
      }
    }

    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > 350000) {
      return canvas.toDataURL('image/jpeg', 0.85);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Uploads an expense bill photo to the Supabase Storage `receipts` bucket
 * (or via FastAPI `/api/expenses/upload-receipt` when configured).
 * Falls back to a local object URL preview when running in sandbox mode without Supabase credentials.
 */
export async function uploadReceiptPhoto(file: File): Promise<{ receiptUrl: string; receiptPath?: string }> {
  validateReceiptFile(file);

  if (isFastApiConfigured && inMemoryAccessToken) {
    const form = new FormData();
    form.append('file', file);
    const data = await apiRequest<{ receipt_url: string; receipt_path: string }>(
      '/api/expenses/upload-receipt',
      { method: 'POST', body: form }
    );
    return { receiptUrl: data.receipt_url, receiptPath: data.receipt_path };
  }

  if (supabase) {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const filePath = `bills/${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('receipts').upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (!error) {
      const { data } = supabase.storage.from('receipts').getPublicUrl(filePath);
      return { receiptUrl: data.publicUrl, receiptPath: filePath };
    }
  }

  // Sandbox preview fallback when Supabase Storage credentials are not yet configured
  return {
    receiptUrl: URL.createObjectURL(file),
  };
}

export function isValidUpiId(upiId?: string | null): boolean {
  if (!upiId) return false;
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/.test(upiId.trim());
}

export function isSafeWorkImageUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 220000;
  }
  if (trimmed.startsWith('/')) {
    return trimmed.length <= 400;
  }
  return isSafeHttpOrBlobUrl(trimmed);
}

/**
 * Compresses a completed-work milestone photo (JPG/PNG/WebP, max 5 MB) to <= 840px wide
 * and uploads to Supabase Storage `receipts/work-updates/` when configured, or returns a
 * compact JPEG data URL (<= 160 KB) so up to 4 photos persist cleanly inside Firestore.
 */
export async function uploadWorkProgressImage(file: File): Promise<string> {
  validateReceiptFile(file);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read uploaded photo.'));
      el.src = objectUrl;
    });

    const maxDim = 840;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not supported.');
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.78)
    );
    if (!blob) throw new Error('Failed to optimize photo.');

    if (supabase) {
      const filePath = `work-updates/${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage.from('receipts').upload(filePath, blob, {
        contentType: 'image/jpeg',
        upsert: false,
      });
      if (!error) {
        const { data } = supabase.storage.from('receipts').getPublicUrl(filePath);
        return data.publicUrl;
      }
    }

    let dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    if (dataUrl.length > 180000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.56);
    }
    if (dataUrl.length > 210000) {
      throw new Error('Photo is still too large after compression. Please choose a smaller image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadUpiPaymentProof(file: File): Promise<{ proofUrl: string; proofPath?: string }> {
  validateReceiptFile(file);

  if (supabase) {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const filePath = `upi-proofs/${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('receipts').upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (!error) {
      const { data } = supabase.storage.from('receipts').getPublicUrl(filePath);
      return { proofUrl: data.publicUrl, proofPath: filePath };
    }
  }

  return { proofUrl: URL.createObjectURL(file) };
}

export interface UpiScanOutput {
  utrNumber: string;
  amount: number | null;
  payerName: string;
  paymentApp: string;
  paymentDate: string;
  statusText: string;
  confidence: 'high' | 'medium' | 'low';
}

/**
 * Sends a validated UPI screenshot image to the server-side Gemini Vision route
 * (/api/extract-upi-receipt) to automatically extract UTR / Transaction Reference ID,
 * paid amount, payer name, and UPI app.
 */
export async function extractUpiFromScreenshot(file: File): Promise<UpiScanOutput> {
  validateReceiptFile(file);

  const imageBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read screenshot file.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read screenshot file.'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/extract-upi-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64,
      mimeType: file.type,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<UpiScanOutput> & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Unable to scan UPI screenshot (${res.status})`);
  }

  return {
    utrNumber: typeof data.utrNumber === 'string' ? data.utrNumber : '',
    amount: typeof data.amount === 'number' ? data.amount : null,
    payerName: typeof data.payerName === 'string' ? data.payerName : '',
    paymentApp: typeof data.paymentApp === 'string' ? data.paymentApp : 'UPI',
    paymentDate: typeof data.paymentDate === 'string' ? data.paymentDate : '',
    statusText: typeof data.statusText === 'string' ? data.statusText : '',
    confidence:
      data.confidence === 'high' || data.confidence === 'medium' || data.confidence === 'low'
        ? data.confidence
        : 'low',
  };
}

export async function downloadBackendReport(format: 'excel' | 'pdf'): Promise<boolean> {
  if (!isFastApiConfigured) return false;
  try {
    const endpoint = format === 'excel' ? '/api/export/excel' : '/api/export/pdf';
    const res = await fetch(`${API_BASE_URL}${endpoint}`);
    if (!res.ok) return false;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    a.download =
      format === 'excel'
        ? `Diamond_Jubilee_Fund_${stamp}.xlsx`
        : `Diamond_Jubilee_Audit_${stamp}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
