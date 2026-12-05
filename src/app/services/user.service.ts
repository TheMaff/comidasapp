// user.service.ts
import { Injectable, inject } from '@angular/core';
import { FirebaseApp } from '@angular/fire/app';
import type { User } from 'firebase/auth';

@Injectable({ providedIn: 'root' })
export class UserService {
    private app = inject(FirebaseApp);

    async ensureProfile(u: User) {
        const { getFirestore, doc, setDoc, getDoc, serverTimestamp } = await import('firebase/firestore');
        const ref = doc(getFirestore(this.app), `users/${u.uid}`);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
            await setDoc(ref, {
                uid: u.uid,
                displayName: u.displayName ?? null,
                email: u.email ?? null,
                photoURL: u.photoURL ?? null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });
        } else {
            await setDoc(ref, {
                displayName: u.displayName ?? null,
                // email: u.email ?? null,
                photoURL: u.photoURL ?? null,
                updatedAt: serverTimestamp()
            }, { merge: true });
        }
    }
}
