import { describeVideo } from './describeVideo';

const box = (name: string, body: number[] = []) => [
  0,
  0,
  0,
  8 + body.length,
  ...[...name].map((c) => c.charCodeAt(0)),
  ...body,
];

test('reports the top-level boxes and the H.264 level', async () => {
  const avcC = box('avcC', [1, 0x42, 0x00, 0x33]);
  const file = new Blob([new Uint8Array([...box('ftyp'), ...box('moov', avcC), ...box('mdat')])]);
  expect(await describeVideo(file)).toBe('codec avc1.420033, boxes: ftyp moov mdat');
});
