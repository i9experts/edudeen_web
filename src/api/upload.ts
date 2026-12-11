import client from './client';
import { ENDPOINTS } from './endpoints';

export interface PublicUploadData {
  url:          string;
  publicId:     string;
  resourceType: string;
}

export interface PrivateUploadData {
  publicId:     string;
  resourceType: string;
  fileName:     string;
  fileSize:     number;
  mimeType:     string;
}

interface UploadApiResponse<T> { success: boolean; message: string; data: T }

/** Optional progress callback (0-100) for long uploads. Uploads always use a 10 min timeout (the default 15 s is too short for big files). */
export type UploadProgress = (percent: number) => void;
const uploadConfig = (onProgress?: UploadProgress) => ({
  timeout: 10 * 60_000,
  ...(onProgress ? { onUploadProgress: (e: { loaded: number; total?: number }) => { if (e.total) onProgress(Math.round((e.loaded / e.total) * 100)); } } : {}),
});

/** `purpose` ('store_logo' | 'store_cover') makes the server also check the image's type, size and dimensions. */
export function apiUploadPublicFile(file: File, onProgress?: UploadProgress, purpose?: string) {
  const fd = new FormData();
  fd.append('file', file);
  if (purpose) fd.append('purpose', purpose);
  return client.post<never, UploadApiResponse<PublicUploadData>>(ENDPOINTS.UPLOAD.PUBLIC_FILE, fd, uploadConfig(onProgress));
}

/** Product video (seller only; mp4 / mov / webm, max 60 MB). Returns the video URL plus an auto poster frame. */
export function apiUploadProductVideo(file: File, onProgress?: UploadProgress) {
  const fd = new FormData();
  fd.append('file', file);
  return client.post<never, UploadApiResponse<PublicUploadData & { posterUrl: string | null }>>(ENDPOINTS.UPLOAD.PRODUCT_VIDEO, fd, uploadConfig(onProgress));
}

/** Review video (buyer; mp4 / mov / webm, max 25 MB). Returns the video URL plus an auto poster frame. */
export function apiUploadReviewVideo(file: File, onProgress?: UploadProgress) {
  const fd = new FormData();
  fd.append('file', file);
  return client.post<never, UploadApiResponse<PublicUploadData & { posterUrl: string | null }>>(ENDPOINTS.UPLOAD.REVIEW_VIDEO, fd, uploadConfig(onProgress));
}

/** `purpose` scopes the private storage folder server-side (e.g. 'kyc_document'
 *  for seller-verification documents) — omit for the original digital-products
 *  upload flow, which keeps its existing default folder. */
export async function apiUploadPrivateFile(file: File, purpose?: string, onProgress?: UploadProgress): Promise<UploadApiResponse<PrivateUploadData>> {
  // Big sold files go straight from the browser to storage (the API never holds them in memory). Anything that
  // cannot do that (storage not R2/B2, bucket without CORS, a purpose like KYC, small files) uses the normal route.
  if (!purpose && file.size >= DIRECT_MIN_BYTES) {
    const direct = await tryDirectPrivateUpload(file, onProgress);
    if (direct) return direct;
  }
  const fd = new FormData();
  fd.append('file', file);
  if (purpose) fd.append('purpose', purpose);
  return client.post<never, UploadApiResponse<PrivateUploadData>>(ENDPOINTS.UPLOAD.PRIVATE_FILE, fd, uploadConfig(onProgress));
}

/** Below this the normal route is just as good (and one round trip). */
const DIRECT_MIN_BYTES = 8 * 1024 * 1024;

interface DirectInit { direct: boolean; uploadUrl?: string; publicId?: string }

/** PUT with progress. Rejects on a network/CORS failure or a non-2xx answer (the caller then falls back). */
function putFile(url: string, file: File, onProgress?: UploadProgress): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.timeout = 10 * 60_000;
    if (onProgress) xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`storage answered ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('storage not reachable'));
    xhr.ontimeout = () => reject(new Error('storage timed out'));
    xhr.send(file);
  });
}

/** null = "use the normal route". A rejection from `complete` (the server judged the file bad) is NOT swallowed. */
async function tryDirectPrivateUpload(file: File, onProgress?: UploadProgress): Promise<UploadApiResponse<PrivateUploadData> | null> {
  let init: DirectInit | undefined;
  try {
    const res = await client.post<never, UploadApiResponse<DirectInit>>(ENDPOINTS.UPLOAD.PRIVATE_FILE_INIT, { fileName: file.name, fileSize: file.size });
    init = res?.data;
  } catch {
    return null; // old API without the route, or a rule the normal route will explain better
  }
  if (!init?.direct || !init.uploadUrl || !init.publicId) return null;
  try {
    await putFile(init.uploadUrl, file, onProgress);
  } catch {
    return null; // most often: the storage bucket has no CORS rule for this site yet
  }
  return client.post<never, UploadApiResponse<PrivateUploadData>>(
    ENDPOINTS.UPLOAD.PRIVATE_FILE_COMPLETE,
    { publicId: init.publicId, fileName: file.name },
    { timeout: 2 * 60_000 },
  );
}
