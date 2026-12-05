import { FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { environment } from '../../../environments/environment';

const connected = new WeakSet<ReturnType<typeof getFirestore>>();

export function configuredFirestore(app?: FirebaseApp) {
    const firestore = app ? getFirestore(app) : getFirestore();
    if (environment.useFirebaseEmulators && !connected.has(firestore)) {
        if (!firestore.app.options.projectId?.startsWith('demo-')) throw new Error('Se requiere un proyecto demo.');
        connectFirestoreEmulator(firestore, '127.0.0.1', 8088);
        connected.add(firestore);
    }
    return firestore;
}
