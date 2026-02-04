import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import './Tab3.css';
import { useEffect, useState } from 'react';

const Tab3: React.FC = () => {

  const [estimate, setEstimate] = useState<any>(null);
  const [remaining, setRemaining] = useState<number>(0);

  useEffect(() => {
    getEsimate();
  }, []);

  async function getEsimate() {
    if (navigator.storage && navigator.storage.estimate) {
      const storageEstimate = await navigator.storage.estimate();
      setEstimate(storageEstimate);
      const { quota, usage } = storageEstimate;
      const remaining = quota && usage ? (quota - usage) / (1024 * 1024 * 1024) : 0;
      setRemaining(remaining);
      console.log(`You have ${remaining.toFixed(2)} GB left.`);
    }
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Settings</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        You have {remaining.toFixed(2)} GB left.
      </IonContent>
    </IonPage>
  );
};

export default Tab3;
