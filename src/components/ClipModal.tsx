import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { downloadOutline, lockClosed, lockOpenOutline, trashOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { getVideo, setLocked, type ClipMeta } from '../lib/clipStore';
import { formatBytes, formatTime } from '../lib/format';
import { clipFile, saveClip } from '../lib/saveClip';

interface Props {
  clip: ClipMeta | undefined;
  onClose: () => void;
  onDelete: (clip: ClipMeta) => void;
}

const Player: React.FC<{ clip: ClipMeta; onDelete: Props['onDelete'] }> = ({ clip, onDelete }) => {
  // Loaded up front so that Save can share it directly from the tap.
  const [loaded, setLoaded] = useState<{ file: File; url: string } | null>();

  useEffect(() => {
    let url = '';
    let cancelled = false;
    void getVideo(clip.id).then((video) => {
      if (cancelled) return;
      if (!video) return setLoaded(null);
      url = URL.createObjectURL(video);
      setLoaded({ file: clipFile(clip, video), url });
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
    // The video never changes for a given id; locking must not reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip.id]);

  return (
    <>
      {loaded ? (
        <video src={loaded.url} controls autoPlay muted playsInline style={{ width: '100%', maxHeight: '45vh' }} />
      ) : (
        <div className="ion-text-center ion-padding">
          {loaded === null ? 'This clip is no longer available.' : <IonSpinner />}
        </div>
      )}
      <p>
        {clip.width}×{clip.height} · {formatBytes(clip.size)}
      </p>
      <IonButton expand="block" disabled={!loaded} onClick={() => void saveClip(loaded!.file)}>
        <IonIcon slot="start" icon={downloadOutline} />
        Save to device
      </IonButton>
      <IonButton expand="block" fill="outline" onClick={() => void setLocked(clip.id, !clip.locked)} className="ion-margin-vertical">
        <IonIcon slot="start" icon={clip.locked ? lockClosed : lockOpenOutline} />
        {clip.locked ? 'Unlock' : 'Lock'}
      </IonButton>
      <IonButton expand="block" color="danger" fill="outline" onClick={() => onDelete(clip)}>
        <IonIcon slot="start" icon={trashOutline} />
        Delete
      </IonButton>
    </>
  );
};

const ClipModal: React.FC<Props> = ({ clip, onClose, onDelete }) => (
  <IonModal isOpen={!!clip} onDidDismiss={onClose} breakpoints={[0, 0.90]} initialBreakpoint={0.90} handleBehavior="none">
    <IonHeader>
      <IonToolbar>
        <IonTitle>{clip && formatTime(clip.startedAt)}</IonTitle>
        <IonButtons slot="end">
          <IonButton onClick={onClose}>Close</IonButton>
        </IonButtons>
      </IonToolbar>
    </IonHeader>
    <IonContent className="ion-padding">
      {clip && <Player clip={clip} onDelete={onDelete} />}
    </IonContent>
  </IonModal>
);

export default ClipModal;
