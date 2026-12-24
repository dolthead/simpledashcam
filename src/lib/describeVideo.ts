/** A summary of an MP4's layout and codec, for reporting files that won't play. */
export async function describeVideo(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));

  const boxes: string[] = [];
  for (let at = 0; at + 8 <= bytes.length; ) {
    const length = view.getUint32(at);
    boxes.push(text(at + 4));
    if (length < 8) break;
    at += length;
  }

  let codec = 'unknown';
  for (let at = 4; at + 8 <= bytes.length; at++) {
    // "avcC" holds H.264's profile and level; "hvc" marks HEVC.
    if (bytes[at] === 0x61 && text(at) === 'avcC') {
      const hex = [...bytes.subarray(at + 5, at + 8)].map((b) => b.toString(16).padStart(2, '0'));
      codec = `avc1.${hex.join('')}`;
      break;
    }
    if (bytes[at] === 0x68 && text(at) === 'hvcC') {
      codec = 'hevc';
      break;
    }
  }

  const shown = boxes.slice(0, 8).join(' ');
  return `codec ${codec}, boxes: ${shown}${boxes.length > 8 ? ` … (${boxes.length})` : ''}`;
}
