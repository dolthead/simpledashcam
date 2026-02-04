import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import './Tab1.css';
import { useRef, useEffect } from 'react';

const Tab1: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (error) {
        console.error('Error accessing camera:', error);
      }
    };

    startCamera();

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
        tracks.forEach((track) => track.stop());
      }
    };
  }, []);

  async function setupStorage() {
    // Access the private file system
    const root = await navigator.storage.getDirectory();
    const fileHandle = await root.getFileHandle('my-video.mp4', { create: true });

    // Create a writable stream (Chrome/Android)
    const writable = await fileHandle.createWritable();
    await writable.write(videoBlob);
    await writable.close();

    if (navigator.storage && navigator.storage.persist) {
      const isPersisted = await navigator.storage.persist();
      console.log(isPersisted ? "Storage is safe from eviction!" : "Storage might be deleted.");
    }
  }

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Web Dash Cam</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <div className="video-container">
          <video ref={videoRef} autoPlay playsInline></video>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Tab1;
