import { IonButton, IonContent, IonModal } from '@ionic/react';
import { useState } from 'react';
import { isIos, isStandalone, promptInstall, useCanPromptInstall } from '../lib/install';

const DISMISSED = 'wdashcam.installDismissed';

const InstallPrompt: React.FC = () => {
  const canPrompt = useCanPromptInstall();
  const [open, setOpen] = useState(() => !isStandalone() && !sessionStorage.getItem(DISMISSED));

  const dismiss = () => {
    sessionStorage.setItem(DISMISSED, '1');
    setOpen(false);
  };

  return (
    <IonModal isOpen={open} onDidDismiss={dismiss} initialBreakpoint={0.6} breakpoints={[0, 0.6, 1]}>
      <IonContent className="ion-padding">
        <h2>Install Dash Cam</h2>
        <p>
          Install the app to run full screen, work offline and better protect your recordings from being
          cleared by the browser.
        </p>
        {canPrompt ? (
          <IonButton expand="block" onClick={() => void promptInstall().then(dismiss)}>
            Install
          </IonButton>
        ) : isIos() ? (
          <>
            <p>
              Tap the <strong>Share</strong> button, then <strong>Add to Home Screen</strong>.
            </p>
            <p>Clips recorded in the browser don’t carry over to the installed app.</p>
          </>
        ) : (
          <p>
            Open your browser’s menu and choose <strong>Install app</strong> or{' '}
            <strong>Add to Home Screen</strong>.
          </p>
        )}
        <IonButton expand="block" fill="clear" onClick={dismiss}>
          Not now
        </IonButton>
      </IonContent>
    </IonModal>
  );
};

export default InstallPrompt;
