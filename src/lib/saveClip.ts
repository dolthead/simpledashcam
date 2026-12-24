import type { ClipMeta } from './clipStore';

/**
 * Readies a stored clip for the player and share sheet. The bytes are copied into
 * memory rather than handed over from the database, and the type is reduced to
 * "video/mp4" or "video/webm": Safari labels its recordings with a codec level
 * (avc1.42000a) far below what is actually in the file.
 */
export async function playableVideo(video: Blob) {
  return new Blob([await video.arrayBuffer()], { type: video.type.split(';')[0] });
}

export function clipFile(clip: ClipMeta, video: Blob) {
  const extension = clip.mimeType.includes('mp4') ? 'mp4' : 'webm';
  const stamp = new Date(clip.startedAt - new Date().getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', '_')
    .replaceAll(':', '-');
  // Share targets reject MIME types that carry codec parameters.
  return new File([video], `dashcam_${stamp}.${extension}`, { type: `video/${extension}` });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Web apps can't write to the photo library directly. The share sheet offers
 * "Save Video" on phones; where files can't be shared, the file is downloaded.
 * Call directly from a tap, with the file already loaded, or sharing is refused.
 * Rejects if sharing fails for any reason but the user closing the sheet.
 */
export async function saveClip(file: File) {
  if (!navigator.canShare?.({ files: [file] })) return download(file);
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    if ((error as Error).name !== 'AbortError') throw error;
  }
}
