import { saveClip } from './saveClip';

const file = new File(['x'], 'a.mp4', { type: 'video/mp4' });

const stubShare = (share: () => Promise<void>) =>
  Object.assign(navigator, { canShare: () => true, share: vi.fn(share) });

test('shares the file', async () => {
  const { share } = stubShare(async () => {});
  await saveClip(file);
  expect(share).toHaveBeenCalledWith({ files: [file] });
});

test('ignores a closed share sheet but reports other failures', async () => {
  stubShare(() => Promise.reject(new DOMException('closed', 'AbortError')));
  await expect(saveClip(file)).resolves.toBeUndefined();
  stubShare(() => Promise.reject(new DOMException('refused', 'NotAllowedError')));
  await expect(saveClip(file)).rejects.toThrow('refused');
});
