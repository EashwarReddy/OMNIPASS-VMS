import { useState, useEffect, createContext, useContext } from 'react';
import { onAuthStateChanged, User, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { UserProfile } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const isPermissionError = error instanceof Error && 
    (error.message.includes('permission-denied') || error.message.toLowerCase().includes('insufficient permissions'));

  if (isPermissionError) {
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: auth.currentUser?.uid,
        email: auth.currentUser?.email,
        emailVerified: auth.currentUser?.emailVerified,
        isAnonymous: auth.currentUser?.isAnonymous,
        tenantId: auth.currentUser?.tenantId,
        providerInfo: auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || []
      },
      operationType,
      path
    };
    const jsonError = JSON.stringify(errInfo);
    console.error('Firestore Security Error: ', jsonError);
    throw new Error(jsonError);
  } else {
    // For other errors (like offline), we just log them gracefully
    console.error(`Firestore ${operationType} Error on ${path}:`, error);
  }
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfilePhoto: (photoURL: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const docPath = `users/${u.uid}`;
        try {
          const docRef = doc(db, 'users', u.uid);
          const docSnap = await getDoc(docRef);
          
          if (docSnap.exists()) {
            const data = docSnap.data() as UserProfile;
            const isAdminEmail = u.email === 'eashwar950@gmail.com';
            
            // Critical fix: If the bootstrap admin exists but has the wrong role (e.g. from an earlier login)
            // automatically correct it to 'admin'.
            if (isAdminEmail && data.role !== 'admin') {
              const updatedProfile: UserProfile = { ...data, role: 'admin' };
              await setDoc(docRef, updatedProfile, { merge: true });
              setProfile(updatedProfile);
            } else {
              setProfile(data);
            }
          } else {
            // New user registration
            const isAdmin = u.email === 'eashwar950@gmail.com';
            const newProfile: UserProfile = {
              uid: u.uid,
              email: u.email || '',
              displayName: u.displayName || '',
              photoURL: u.photoURL || '',
              role: isAdmin ? 'admin' : 'visitor',
              createdAt: new Date().toISOString()
            };
            await setDoc(docRef, newProfile);
            setProfile(newProfile);
          }
        } catch (err) {
          console.error("Profile fetch error:", err);
          // Only throw structured error for Permission issues, but for connectivity we just log
          handleFirestoreError(err, OperationType.GET, docPath);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
  }, []);

  const login = async () => {
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      // Force account selection to avoid auto-login loops if there were issues
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err: any) {
      console.error("Login error:", err);
      let message = "Failed to sign in. Please try again.";
      if (err.code === 'auth/unauthorized-domain') {
        message = "This domain is not authorized in Firebase. Please add this URL to the 'Authorized domains' list in the Firebase console.";
      } else if (err.code === 'auth/popup-closed-by-user') {
        message = "Sign-in popup was closed before completion.";
      } else if (err.code === 'auth/cancelled-by-user') {
        message = "Sign-in was cancelled.";
      }
      setError(message);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const updateProfilePhoto = async (photoURL: string) => {
    if (!user) return;
    const docPath = `users/${user.uid}`;
    try {
      const docRef = doc(db, 'users', user.uid);
      await setDoc(docRef, { photoURL }, { merge: true });
      setProfile(prev => prev ? { ...prev, photoURL } : null);
    } catch (err) {
      console.error("Update photo error:", err);
      handleFirestoreError(err, OperationType.WRITE, docPath);
    }
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, error, login, logout, updateProfilePhoto }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
