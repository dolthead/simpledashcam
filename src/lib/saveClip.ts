import type { ClipMeta } from './clipStore';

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
 * Web apps can't write to the photo library directly. On phones the share sheet
 * offers "Save Video"; elsewhere the file is downloaded.
 * Call directly from a tap, with the file already loaded, or sharing is refused.
 */
export async function saveClip(file: File) {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
  }
  download(file);
}
