import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  BodyMeasurementEntry,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';

const app = initializeApp(firebaseConfig);
export const db = getFirestoreCompat();
export const auth = getAuth(app);

function getFirestoreCompat() {
  // Lazy import of getFirestore to ensure databaseId is passed
  return initializeFirestoreInstance();
}

import { getFirestore } from 'firebase/firestore';
function initializeFirestoreInstance() {
  return getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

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
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function subscribeToAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogleAccount(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || 'id_default';
}

export async function syncProfileToFirestore(
  assessment: UserAssessment,
  plan: WeeklyTrainingPlan
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);

  try {
    const existingSnap = await getDoc(docRef);
    const payloadBase = {
      userId: uid,
      name: (assessment.name || 'Atleta KINETIX').slice(0, 100),
      age: Math.min(110, Math.max(12, Number(assessment.age) || 28)),
      sex: (assessment.sex || 'No especificado').slice(0, 30),
      heightCm: Math.min(250, Math.max(100, Number(assessment.heightCm) || 175)),
      currentWeightKg: Math.min(300, Math.max(30, Number(assessment.currentWeightKg) || 75)),
      targetWeightKg: Math.min(300, Math.max(30, Number(assessment.targetWeightKg) || 75)),
      experienceLevel: (['principiante', 'intermedio', 'avanzado'].includes(
        assessment.experienceLevel
      )
        ? assessment.experienceLevel
        : 'intermedio') as 'principiante' | 'intermedio' | 'avanzado',
      primaryGoal: (assessment.primaryGoal || 'Hipertrofia').slice(0, 80),
      daysPerWeek: Math.min(7, Math.max(1, Number(assessment.daysPerWeek) || 4)),
      minutesPerSession: Math.min(240, Math.max(15, Number(assessment.minutesPerSession) || 60)),
      equipmentType: (assessment.equipmentCategory || 'Gimnasio completo').slice(0, 60),
      activePlanName: (plan.planName || 'Programa Personalizado IA').slice(0, 120),
      updatedAt: serverTimestamp(),
    };

    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...payloadBase,
        createdAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data();
      await setDoc(docRef, {
        ...payloadBase,
        createdAt: existingData.createdAt,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncWorkoutSessionToFirestore(session: WorkoutSessionLog): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = sanitizeId(user.uid);
  const workoutId = sanitizeId(session.id);
  const path = `users/${uid}/workouts/${workoutId}`;

  let topExerciseName = 'Entrenamiento general';
  let topWeightKg = 0;

  for (const ex of session.exercises) {
    for (const st of ex.sets) {
      if (st.completed && st.weightKg >= topWeightKg) {
        topWeightKg = st.weightKg;
        topExerciseName = ex.exerciseName;
      }
    }
  }

  try {
    await setDoc(doc(db, 'users', uid, 'workouts', workoutId), {
      workoutId,
      userId: uid,
      workoutName: (session.workoutName || 'Sesión de entrenamiento').slice(0, 120),
      muscleGroup: (session.focusMuscleGroups.join(', ') || 'General').slice(0, 80),
      dateStr: session.dateStr.slice(0, 20),
      durationMinutes: Math.min(600, Math.max(0, Number(session.durationMinutes) || 0)),
      totalVolumeKg: Math.min(500000, Math.max(0, Number(session.totalVolumeKg) || 0)),
      completedSetsCount: Math.min(200, Math.max(0, Number(session.completedSetsCount) || 0)),
      topExerciseName: topExerciseName.slice(0, 100),
      topWeightKg: Math.min(2000, Math.max(0, Number(topWeightKg) || 0)),
      status: session.status === 'skipped' ? 'skipped' : 'completed',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncMeasurementToFirestore(entry: BodyMeasurementEntry): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = sanitizeId(user.uid);
  const measurementId = sanitizeId(entry.id);
  const path = `users/${uid}/measurements/${measurementId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'measurements', measurementId), {
      measurementId,
      userId: uid,
      dateStr: entry.dateStr.slice(0, 20),
      weightKg: Math.min(350, Math.max(0, Number(entry.weightKg) || 0)),
      chestCm: Math.min(250, Math.max(0, Number(entry.chestCm) || 0)),
      waistCm: Math.min(250, Math.max(0, Number(entry.waistCm) || 0)),
      shouldersCm: Math.min(250, Math.max(0, Number(entry.shouldersCm) || 0)),
      bicepsCm: Math.min(120, Math.max(0, Number(entry.bicepsCm) || 0)),
      forearmsCm: Math.min(120, Math.max(0, Number(entry.forearmsCm) || 0)),
      thighsCm: Math.min(150, Math.max(0, Number(entry.thighsCm) || 0)),
      calvesCm: Math.min(120, Math.max(0, Number(entry.calvesCm) || 0)),
      glutesCm: Math.min(250, Math.max(0, Number(entry.glutesCm) || 0)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCloudMeasurementLogs(): Promise<BodyMeasurementEntry[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];

  const uid = sanitizeId(user.uid);
  const path = `users/${uid}/measurements`;

  try {
    const q = query(
      collection(db, 'users', uid, 'measurements'),
      where('userId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.measurementId,
        dateStr: data.dateStr,
        weightKg: data.weightKg,
        chestCm: data.chestCm,
        waistCm: data.waistCm,
        shouldersCm: data.shouldersCm,
        bicepsCm: data.bicepsCm,
        forearmsCm: data.forearmsCm,
        thighsCm: data.thighsCm,
        calvesCm: data.calvesCm,
        glutesCm: data.glutesCm,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteAllUserCloudData(): Promise<{
  deletedWorkouts: number;
  deletedMeasurements: number;
  deletedProfile: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { deletedWorkouts: 0, deletedMeasurements: 0, deletedProfile: false };
  }

  let deletedWorkouts = 0;
  let deletedMeasurements = 0;
  let deletedProfile = false;

  const uid = sanitizeId(user.uid);

  if (user.emailVerified) {
    try {
      const { deleteDoc } = await import('firebase/firestore');

      // 1. Delete all workout logs in /users/{uid}/workouts before deleting parent
      const workoutsQuery = query(
        collection(db, 'users', uid, 'workouts'),
        where('userId', '==', uid),
        limit(100)
      );
      const workoutsSnap = await getDocs(workoutsQuery);
      for (const d of workoutsSnap.docs) {
        await deleteDoc(d.ref);
        deletedWorkouts++;
      }

      // 2. Delete all measurement logs in /users/{uid}/measurements before deleting parent
      const measurementsQuery = query(
        collection(db, 'users', uid, 'measurements'),
        where('userId', '==', uid),
        limit(100)
      );
      const measurementsSnap = await getDocs(measurementsQuery);
      for (const d of measurementsSnap.docs) {
        await deleteDoc(d.ref);
        deletedMeasurements++;
      }

      // 3. Delete parent UserProfile document /users/{uid}
      const userDocRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userDocRef);
      if (userSnap.exists()) {
        await deleteDoc(userDocRef);
        deletedProfile = true;
      }
    } catch (err) {
      console.warn('Cloud Firestore document cleanup notice:', err);
    }
  }

  // 4. Delete or sign out the Firebase Auth user
  try {
    const { deleteUser } = await import('firebase/auth');
    await deleteUser(user);
  } catch {
    try {
      await signOut(auth);
    } catch {
      // Already signed out
    }
  }

  return { deletedWorkouts, deletedMeasurements, deletedProfile };
}
