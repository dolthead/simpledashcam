import {
  IonButton,
  IonContent,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonToggle,
  useIonAlert,
  useIonViewWillEnter,
} from '@ionic/react';
import { useState } from 'react';
import DualCameraCheck from '../components/DualCameraCheck';
import { deleteUnlocked, rotate } from '../lib/clipStore';
import { formatBytes } from '../lib/format';
import { recorder, useRecorder } from '../lib/recorder';
import { updateSettings, useSettings, videoBitrate, type Settings } from '../lib/settings';

const ASSUMED = { max: [3840, 2160], '1080': [1920, 1080], '720': [1280, 720] };

const SettingsPage: React.FC = () => {
  const settings = useSettings();
  const { recording } = useRecorder();
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean }>();
  const [presentAlert] = useIonAlert();

  const refresh = async () => {
    if (!navigator.storage?.estimate) return;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const persisted = (await navigator.storage.persisted?.()) ?? false;
    setStorage({ usage, quota, persisted });
  };
  useIonViewWillEnter(() => void refresh());

  const changeCamera = (patch: Partial<Settings>) => {
    updateSettings(patch);
    void recorder.reconfigure();
  };

  const [width, height] = ASSUMED[settings.resolution];
  const needed =
    (videoBitrate(width, height, settings.quality) / 8) * settings.clipSeconds * settings.maxClips;

  const confirmDeleteAll = () =>
    void presentAlert({
      header: 'Delete all unlocked clips?',
      message: 'Locked clips are kept.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => void deleteUnlocked().then(refresh) },
      ],
    });

  return (
    <IonPage>
      <IonContent className="safe-top">
        <IonList>
          <IonListHeader>
            <IonLabel>Camera</IonLabel>
          </IonListHeader>
          {recording && (
            <IonItem>
              <IonNote>Stop recording to change camera settings.</IonNote>
            </IonItem>
          )}
          <IonItem>
            <IonSelect
              label="Camera"
              disabled={recording}
              value={settings.camera}
              onIonChange={(e) => changeCamera({ camera: e.detail.value })}
            >
              <IonSelectOption value="environment">Rear</IonSelectOption>
              <IonSelectOption value="user">Front</IonSelectOption>
            </IonSelect>
          </IonItem>
          <IonItem>
            <IonSelect
              label="Resolution"
              disabled={recording}
              value={settings.resolution}
              onIonChange={(e) => changeCamera({ resolution: e.detail.value })}
            >
              <IonSelectOption value="max">Highest available</IonSelectOption>
              <IonSelectOption value="1080">1080p</IonSelectOption>
              <IonSelectOption value="720">720p</IonSelectOption>
            </IonSelect>
          </IonItem>
          <IonItem>
            <IonSelect
              label="Quality"
              disabled={recording}
              value={settings.quality}
              onIonChange={(e) => updateSettings({ quality: e.detail.value })}
            >
              <IonSelectOption value="high">High</IonSelectOption>
              <IonSelectOption value="standard">Standard</IonSelectOption>
              <IonSelectOption value="saver">Space saver</IonSelectOption>
            </IonSelect>
          </IonItem>
          <IonItem>
            <IonToggle
              disabled={recording}
              checked={settings.audio}
              onIonChange={(e) => changeCamera({ audio: e.detail.checked })}
            >
              Record audio
            </IonToggle>
          </IonItem>
          <DualCameraCheck disabled={recording} />

          <IonListHeader>
            <IonLabel>Recording</IonLabel>
          </IonListHeader>
          <IonItem>
            <IonSelect
              label="Clips to keep"
              value={settings.maxClips}
              onIonChange={(e) => {
                const maxClips: number = e.detail.value;
                const apply = () => {
                  updateSettings({ maxClips });
                  void rotate(maxClips).then(refresh);
                };
                if (maxClips >= settings.maxClips) return apply();
                void presentAlert({
                  header: `Keep only ${maxClips} clips?`,
                  message: 'Older unlocked clips are deleted now.',
                  // Re-renders the select with the unchanged value.
                  buttons: [
                    { text: 'Cancel', role: 'cancel', handler: () => updateSettings({}) },
                    { text: 'OK', handler: apply },
                  ],
                  backdropDismiss: false,
                });
              }}
            >
              {[30, 60, 90, 120].map((n) => (
                <IonSelectOption key={n} value={n}>
                  {n}
                </IonSelectOption>
              ))}
            </IonSelect>
          </IonItem>
          <IonItem>
            <IonToggle
              checked={settings.autoStart}
              onIonChange={(e) => updateSettings({ autoStart: e.detail.checked })}
            >
              Start recording when app opens
            </IonToggle>
          </IonItem>
          <IonItem>
            <IonToggle
              disabled={recording}
              checked={settings.keepAwake}
              onIonChange={(e) => updateSettings({ keepAwake: e.detail.checked })}
            >
              Keep screen on while recording
            </IonToggle>
          </IonItem>

          <IonListHeader>
            <IonLabel>Storage</IonLabel>
          </IonListHeader>
          <IonItem lines="none">
            <IonLabel className="ion-text-wrap">
              <p>
                {settings.maxClips} clips need about {formatBytes(needed)}.
              </p>
              {storage && (
                <>
                  <p>
                    {formatBytes(storage.usage)} used,{' '}
                    {formatBytes(Math.max(0, storage.quota - storage.usage))} available to the app.
                  </p>
                  <p>
                    {storage.persisted
                      ? 'The browser will not clear your clips automatically.'
                      : 'The browser may clear clips if the device runs low on space. Save important ones.'}
                  </p>
                </>
              )}
            </IonLabel>
          </IonItem>
        </IonList>
        <div className="ion-margin-horizontal">
          <IonButton expand="block" color="danger" fill="outline" onClick={confirmDeleteAll}>
            Delete unlocked clips
          </IonButton>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default SettingsPage;
