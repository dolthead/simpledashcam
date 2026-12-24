import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonListHeader,
  IonPage,
  IonThumbnail,
  useIonAlert,
} from '@ionic/react';
import { lockClosed, lockOpenOutline, videocamOutline } from 'ionicons/icons';
import { useState } from 'react';
import ClipModal from '../components/ClipModal';
import { deleteClip, setLocked, type ClipMeta } from '../lib/clipStore';
import { formatBytes, formatDuration, formatTime } from '../lib/format';
import { useClips } from '../lib/useClips';

const GalleryPage: React.FC = () => {
  const clips = useClips();
  const [openId, setOpenId] = useState<number>();
  const [presentAlert] = useIonAlert();

  const confirmDelete = (clip: ClipMeta) =>
    void presentAlert({
      header: clip.locked ? 'Delete locked clip?' : 'Delete clip?',
      message: formatTime(clip.startedAt),
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            setOpenId(undefined);
            void deleteClip(clip.id);
          },
        },
      ],
    });

  const locked = clips.filter((c) => c.locked).length;
  const total = clips.reduce((sum, c) => sum + c.size, 0);

  return (
    <IonPage>
      <IonContent className="safe-top">
        {clips.length === 0 ? (
          <div className="ion-padding ion-text-center">No clips yet. Start recording to fill the gallery.</div>
        ) : (
          <IonList>
            <IonListHeader>
              <IonLabel>
                {clips.length} clips · {locked} locked · {formatBytes(total)}
              </IonLabel>
            </IonListHeader>
            {clips.map((clip) => (
              <IonItemSliding key={clip.id}>
                <IonItem button detail={false} data-testid="clip" onClick={() => setOpenId(clip.id)}>
                  <IonThumbnail slot="start">
                    {clip.thumbnail ? (
                      <img src={clip.thumbnail} alt="" />
                    ) : (
                      <IonIcon icon={videocamOutline} size="large" aria-hidden="true" />
                    )}
                  </IonThumbnail>
                  <IonLabel>
                    <h2>{formatTime(clip.startedAt)}</h2>
                    <p>
                      {formatDuration(clip.durationMs)} · {formatBytes(clip.size)}
                    </p>
                  </IonLabel>
                  <IonButton
                    slot="end"
                    fill="clear"
                    size="large"
                    color={clip.locked ? 'navy' : '--var(--ion-color-contrast)'}
                    aria-label={clip.locked ? 'Unlock clip' : 'Lock clip'}
                    onClick={(e) => {
                      e.stopPropagation();
                      void setLocked(clip.id, !clip.locked);
                    }}
                  >
                    <IonIcon slot="icon-only" icon={clip.locked ? lockClosed : lockOpenOutline} />
                  </IonButton>
                </IonItem>
                <IonItemOptions side="end">
                  <IonItemOption color="danger" onClick={() => confirmDelete(clip)}>
                    Delete
                  </IonItemOption>
                </IonItemOptions>
              </IonItemSliding>
            ))}
          </IonList>
        )}
        <ClipModal
          clip={clips.find((c) => c.id === openId)}
          onClose={() => setOpenId(undefined)}
          onDelete={confirmDelete}
        />
      </IonContent>
    </IonPage>
  );
};

export default GalleryPage;
