/** Save a blob through a temporary link. The object URL is revoked only after the browser has had time to start the download. */
export const REVOKE_DELAY_MS = 30_000;

export function downloadBlob(blob: Blob, filename: string, revokeAfterMs = REVOKE_DELAY_MS): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), revokeAfterMs);
}
