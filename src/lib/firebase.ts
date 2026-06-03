import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase app
const app = initializeApp(firebaseConfig);

// Initialize Firestore with specific settings for better reliability in restricted environments
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  experimentalForceLongPolling: true,
}, firebaseConfig.firestoreDatabaseId || '(default)');

export const auth = getAuth(app);

// Connectivity check as per instructions
async function testConnection() {
  try {
    console.log("Checking Firestore connection for database:", firebaseConfig.firestoreDatabaseId);
    // Regular getDoc might be better for an initial check to allow local cache if any
    await getDocFromServer(doc(db, 'system', 'connection-health'));
    console.log("Firestore connection test: SUCCESS");
  } catch (error) {
    // Log but don't crash the entire flow in the init script
    console.warn("Firestore connectivity warning:", error);
  }
}

// In development, we want to know early if things are broken
if (typeof window !== 'undefined') {
  testConnection();
}
