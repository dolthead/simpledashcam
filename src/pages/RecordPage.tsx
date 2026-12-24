import {
  IonButton,
  IonContent,
  IonFab,
  IonFabButton,
  IonIcon,
  IonPage,
  useIonViewDidLeave,
  useIonViewWillEnter,
} from '@ionic/react';
import { cameraReverseOutline, lockClosed, lockOpenOutline, radioButtonOn, stop } from 'ionicons/icons';
import { useEffect, useRef, useState } from 'react';
import { formatDuration } from '../lib/format';
import { recorder, useRecorder } from '../lib/recorder';
import { getSettings } from '../lib/settings';
import './RecordPage.css';

let autoStarted = false;

const RecordPage: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { stream, recording, clipStartedAt, lockCurrent, width, height, error } = useRecorder();
  const [now, setNow] = useState(Date.now);

  useIonViewWillEnter(() => {
    void recorder.showPreview(true);
    if (getSettings().autoStart && !autoStarted) void recorder.start();
    autoStarted = true;
  });
  useIonViewDidLeave(() => void recorder.showPreview(false));

  useEffect(() => {
    const video = videoRef.current!;
    video.srcObject = stream;
    recorder.setPreviewElement(video);
  }, [stream]);

  useEffect(() => {
    if (!recording) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [recording]);

  return (
    <IonPage>
      <IonContent className="safe-top" scrollY={false}>
        <div className="viewfinder">
          <video ref={videoRef} autoPlay muted playsInline />

          <div className="status">
            {recording && (
              <span className="badge rec" data-testid="rec-status">
                ● REC {formatDuration(now - clipStartedAt)}
              </span>
            )}
            {stream && width > 0 && (
              <span className="badge">
                {width}×{height}
              </span>
            )}
          </div>

          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}

          <div className="controls">
            <IonButton
              data-testid="record"
              size="large"
              shape="round"
              color={recording ? 'light' : 'danger'}
              onClick={() => void (recording ? recorder.stop() : recorder.start())}
            >
              <IonIcon slot="start" icon={recording ? stop : radioButtonOn} />
              {recording ? 'Stop' : 'Record'}
            </IonButton>
            {recording && (
              <IonButton
                data-testid="lock-current"
                size="large"
                shape="round"
                color={lockCurrent ? 'warning' : 'medium'}
                aria-pressed={lockCurrent}
                onClick={() => recorder.toggleLock()}
              >
                <IonIcon slot="start" icon={lockCurrent ? lockClosed : lockOpenOutline} />
                {lockCurrent ? 'Locked' : 'Lock clip'}
              </IonButton>
            )}
          </div>
        </div>
        <IonFab slot="fixed" vertical="top" horizontal="end">
          <IonFabButton
            data-testid="flip"
            color="dark"
            aria-label="Flip camera"
            onClick={() => void recorder.flip()}
          >
            <IonIcon icon={cameraReverseOutline} />
          </IonFabButton>
        </IonFab>
      </IonContent>
    </IonPage>
  );
};

export default RecordPage;
