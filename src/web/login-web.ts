// Apoio do login do painel web. Fica em src/web (e não em src/lib) porque só a web usa.
import { sendPasswordResetEmail } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '$lib/firebase';

export const enviarRecuperacao = (email: string) => sendPasswordResetEmail(auth, email);

export const temPerfil = async (uid: string) => (await getDoc(doc(db, 'users', uid))).exists();
