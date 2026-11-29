import type { StudioPhoto } from '@finishroll/shared';
import { ApiError, fallbackMessage, toApiError } from './api';
import type { PreparedPhoto } from './photo-prep';

/**
 * POST one photo as multipart with XHR, for upload progress. Resolves with
 * the API's StudioPhoto or rejects with an ApiError.
 */
export function uploadPhoto(
  url: string,
  file: File,
  prepared: PreparedPhoto,
  bibs: string,
  onProgress: (fraction: number) => void,
): { promise: Promise<StudioPhoto>; abort: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<StudioPhoto>((resolve, reject) => {
    const form = new FormData();
    form.append('original', file, file.name);
    form.append('preview', prepared.preview, 'preview.jpg');
    form.append('thumb', prepared.thumb, 'thumb.jpg');
    form.append('width', String(prepared.width));
    form.append('height', String(prepared.height));
    if (bibs) form.append('bibs', bibs);

    xhr.open('POST', url);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let body: unknown = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        body = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as StudioPhoto);
      else reject(toApiError(xhr.status, body));
    };
    xhr.onerror = () => reject(new ApiError(0, 'network', fallbackMessage(0)));
    xhr.onabort = () => reject(new ApiError(0, 'aborted', 'Upload cancelled.'));
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}
