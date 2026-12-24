// Temporary: finds out whether a phone can run both cameras at once.
// To remove, delete this file and its use in SettingsPage.
import { IonButton } from '@ionic/react';
import { useState } from 'react';

const SIZES = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
];

const open = (facing: 'environment' | 'user', size: (typeof SIZES)[number]) =>
  navigator.mediaDevices.getUserMedia({
    video: { facingMode: { exact: facing }, width: { ideal: size.width }, height: { ideal: size.height } },
  });

/** Plays a stream for a moment and reports whether new frames are still arriving. */
async function watch(stream: MediaStream) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const before = video.currentTime;
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const [track] = stream.getVideoTracks();
  const live = track.readyState === 'live' && !track.muted && video.currentTime > before;
  return { live, size: `${video.videoWidth}×${video.videoHeight}` };
}

async function attempt(size: (typeof SIZES)[number]) {
  const streams: MediaStream[] = [];
  try {
    streams.push(await open('environment', size));
    streams.push(await open('user', size));
    // Watched together: the first camera may stall once the second one starts.
    const [rear, front] = await Promise.all(streams.map(watch));
    const describe = (r: typeof rear) => (r.live ? `working at ${r.size}` : 'stopped');
    return { ok: rear.live && front.live, text: `rear ${describe(rear)}, front ${describe(front)}` };
  } catch (error) {
    const failed = streams.length === 0 ? 'rear' : 'front';
    const { name, message } = error as Error;
    return { ok: false, text: `${failed} camera failed: ${name} ${message}` };
  } finally {
    streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  }
}

const DualCameraCheck: React.FC<{ disabled: boolean }> = ({ disabled }) => {
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<string[]>([]);

  const run = async () => {
    setRunning(true);
    const lines: string[] = [];
    let supported = false;
    for (const size of SIZES) {
      const result = await attempt(size);
      lines.push(`Asked for ${size.height}p: ${result.text}`);
      supported ||= result.ok;
      // Some phones release a camera a moment after it is stopped.
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    lines.unshift(supported ? 'Both cameras work at once.' : 'Both cameras do NOT work at once.');
    setReport([...lines, navigator.userAgent]);
    setRunning(false);
  };

  return (
    <div className="ion-padding">
      <IonButton expand="block" fill="outline" disabled={disabled || running} onClick={() => void run()}>
        {running ? 'Checking…' : 'Test both cameras'}
      </IonButton>
      <div role="status" style={{ userSelect: 'text', WebkitUserSelect: 'text' }}>
        {report.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </div>
  );
};

export default DualCameraCheck;
