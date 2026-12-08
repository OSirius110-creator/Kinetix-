import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Apple, Bot, Dumbbell, User as UserIcon, WifiOff } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  BodyMeasurementEntry,
  DefinitiveAIAnalysis,
  ExerciseDefinition,
  ExercisePreferenceState,
  NotificationPreferences,
  ProgressPhotoEntry,
  SubstitutionReason,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from './types/fitness';
import {
  applyTargetedSlotSubstitution,
  createDefaultExercisePreferenceState,
  recordAcceptedExercise,
} from './utils/substitutionEngine';
import {
  FoodDatabaseItem,
  HydrationDayLog,
  LoggedFoodEntry,
  NutritionAssessment,
  NutritionNotificationPreferences,
  NutritionalTargets,
  ShoppingListItem,
  WeeklyMealPlan,
} from './types/nutrition';
import {
  applyIntelligentPlanAdaptation,
  createDemoSeedState,
  generatePersonalizedPlan,
} from './utils/trainingEngine';
import {
  calculateNutritionalTargets,
  createNutritionDemoSeed,
  generateSmartShoppingList,
  generateWeeklyMealPlan,
  summarizeDailyIntake,
} from './utils/nutritionEngine';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_NUTRITION_NOTIFICATION_PREFS,
  dispatchNativeNotification,
  NOTIFICATION_TEMPLATES,
  NUTRITION_NOTIFICATION_TEMPLATES,
} from './services/notificationsService';
import {
  deleteAllUserCloudData,
  signInWithGoogleAccount,
  signOutAccount,
  subscribeToAuth,
  syncMeasurementToFirestore,
  syncProfileToFirestore,
  syncWorkoutSessionToFirestore,
} from './services/firebaseClient';
import {
  ACCOUNT_BASE_STORAGE_KEYS,
  ActiveAccountMeta,
  createBlankAccountState,
  getAccountScopedStorageKey,
  purgeAccountStorageKeys,
  RegistrationInput,
} from './utils/accountEngine';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkoutView } from './components/WorkoutView';
import { NutritionView } from './components/NutritionView';
import { ProgressView } from './components/ProgressView';
import { ProfileView } from './components/ProfileView';
import { WelcomeAccountScreen } from './components/AccountManagementView';
import { ExerciseDetailModal } from './components/ExerciseDetailModal';
import { InitialAssessmentModal } from './components/InitialAssessmentModal';
import { NutritionAssessmentModal } from './components/NutritionAssessmentModal';
import { AICoachModal } from './components/AICoachModal';

const STORAGE_KEYS = ACCOUNT_BASE_STORAGE_KEYS;

type MainTab = 'ENTRENAMIENTO' | 'NUTRICIÓN' | 'PROGRESO' | 'PERFIL';

export default function App() {
  const seed = createDemoSeedState();
  const nutritionSeed = createNutritionDemoSeed(seed.assessment, seed.plan);

  const [activeAccount, setActiveAccount] = useState<ActiveAccountMeta>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_ACCOUNT);
      if (raw) {
        return JSON.parse(raw) as ActiveAccountMeta;
      }
    } catch {
      // Fallback
    }
    return {
      userId: 'default_local',
      name: seed.assessment.name,
      email: 'carlos.mendoza@kinetix.ai',
      authMethod: 'local',
      createdAt: new Date().toISOString(),
    };
  });

  // Session token kept strictly in memory (never written to localStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [isAtWelcomeScreen, setIsAtWelcomeScreen] = useState<boolean>(false);
  const [deletionReceipt, setDeletionReceipt] = useState<{
    operationId: string;
    deletedAt: string;
    backupRetentionNotice: string;
  } | null>(null);
  const [accountInstanceKey, setAccountInstanceKey] = useState<number>(1);

  const scopedKey = (baseKey: string) =>
    getAccountScopedStorageKey(baseKey, activeAccount.userId);

  const [activeTab, setActiveTab] = useState<MainTab>('ENTRENAMIENTO');
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return true;
      const saved = localStorage.getItem(
        getAccountScopedStorageKey(STORAGE_KEYS.HAS_COMPLETED_ASSESSMENT, activeAccount.userId)
      );
      return saved === 'true';
    }
    return false;
  });

  const [showAssessmentModal, setShowAssessmentModal] = useState<boolean>(
    () => !hasCompletedOnboarding
  );
  const [showNutritionAssessmentModal, setShowNutritionAssessmentModal] = useState<boolean>(false);

  const [assessment, setAssessment] = useState<UserAssessment>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.ASSESSMENT));
      return raw ? JSON.parse(raw) : seed.assessment;
    } catch {
      return seed.assessment;
    }
  });

  const [plan, setPlan] = useState<WeeklyTrainingPlan>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.PLAN));
      return raw ? JSON.parse(raw) : seed.plan;
    } catch {
      return seed.plan;
    }
  });

  const [sessions, setSessions] = useState<WorkoutSessionLog[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.SESSIONS));
      return raw ? JSON.parse(raw) : seed.sessions;
    } catch {
      return seed.sessions;
    }
  });

  const [measurements, setMeasurements] = useState<BodyMeasurementEntry[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.MEASUREMENTS));
      return raw ? JSON.parse(raw) : seed.measurements;
    } catch {
      return seed.measurements;
    }
  });

  const [photos, setPhotos] = useState<ProgressPhotoEntry[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.PHOTOS));
      return raw ? JSON.parse(raw) : seed.photos;
    } catch {
      return seed.photos;
    }
  });

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.NOTIFICATIONS));
      return raw ? JSON.parse(raw) : DEFAULT_NOTIFICATION_PREFS;
    } catch {
      return DEFAULT_NOTIFICATION_PREFS;
    }
  });

  const [avatarUrl, setAvatarUrl] = useState<string>(() => {
    return (
      localStorage.getItem(scopedKey(STORAGE_KEYS.AVATAR)) ||
      '/src/assets/images/athlete_avatar_profile_1796687331746.jpg'
    );
  });

  // NUTRITION IA STATES
  const [nutritionAssessment, setNutritionAssessment] = useState<NutritionAssessment>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.NUTRITION_ASSESSMENT));
      return raw ? JSON.parse(raw) : nutritionSeed.assessment;
    } catch {
      return nutritionSeed.assessment;
    }
  });

  const [nutritionalTargets, setNutritionalTargets] = useState<NutritionalTargets>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.NUTRITION_TARGETS));
      return raw ? JSON.parse(raw) : nutritionSeed.targets;
    } catch {
      return nutritionSeed.targets;
    }
  });

  const [mealPlan, setMealPlan] = useState<WeeklyMealPlan>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.MEAL_PLAN));
      return raw ? JSON.parse(raw) : nutritionSeed.mealPlan;
    } catch {
      return nutritionSeed.mealPlan;
    }
  });

  const [foodLogs, setFoodLogs] = useState<LoggedFoodEntry[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.FOOD_LOGS));
      return raw ? JSON.parse(raw) : nutritionSeed.foodLogs;
    } catch {
      return nutritionSeed.foodLogs;
    }
  });

  const [hydrationLogs, setHydrationLogs] = useState<HydrationDayLog[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.HYDRATION_LOGS));
      return raw ? JSON.parse(raw) : nutritionSeed.hydrationLogs;
    } catch {
      return nutritionSeed.hydrationLogs;
    }
  });

  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.SHOPPING_LIST));
      return raw ? JSON.parse(raw) : nutritionSeed.shoppingList;
    } catch {
      return nutritionSeed.shoppingList;
    }
  });

  const [customFoods, setCustomFoods] = useState<FoodDatabaseItem[]>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.CUSTOM_FOODS));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [nutritionNotifPrefs, setNutritionNotifPrefs] = useState<NutritionNotificationPreferences>(
    () => {
      try {
        const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.NUTRITION_NOTIFICATIONS));
        return raw ? JSON.parse(raw) : DEFAULT_NUTRITION_NOTIFICATION_PREFS;
      } catch {
        return DEFAULT_NUTRITION_NOTIFICATION_PREFS;
      }
    }
  );

  const [exercisePreferences, setExercisePreferences] = useState<ExercisePreferenceState>(() => {
    try {
      const raw = localStorage.getItem(scopedKey(STORAGE_KEYS.EXERCISE_PREFERENCES));
      return raw ? JSON.parse(raw) : createDefaultExercisePreferenceState();
    } catch {
      return createDefaultExercisePreferenceState();
    }
  });

  const [inspectedExercise, setInspectedExercise] = useState<ExerciseDefinition | null>(null);
  const [isAICoachOpen, setIsAICoachOpen] = useState(false);
  const [aiCoachPrompt, setAiCoachPrompt] = useState<string | undefined>(undefined);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);

  const isOnline = useOnlineStatus();

  // Persist all user records locally scoped to the active account ID
  useEffect(() => {
    if (isAtWelcomeScreen) return;
    try {
      const uid = activeAccount.userId;
      localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(activeAccount));
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.ASSESSMENT, uid),
        JSON.stringify(assessment)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.PLAN, uid),
        JSON.stringify(plan)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.SESSIONS, uid),
        JSON.stringify(sessions)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.MEASUREMENTS, uid),
        JSON.stringify(measurements)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.PHOTOS, uid),
        JSON.stringify(photos)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.NOTIFICATIONS, uid),
        JSON.stringify(notificationPrefs)
      );
      localStorage.setItem(getAccountScopedStorageKey(STORAGE_KEYS.AVATAR, uid), avatarUrl);
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.NUTRITION_ASSESSMENT, uid),
        JSON.stringify(nutritionAssessment)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.NUTRITION_TARGETS, uid),
        JSON.stringify(nutritionalTargets)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.MEAL_PLAN, uid),
        JSON.stringify(mealPlan)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.FOOD_LOGS, uid),
        JSON.stringify(foodLogs)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.HYDRATION_LOGS, uid),
        JSON.stringify(hydrationLogs)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.SHOPPING_LIST, uid),
        JSON.stringify(shoppingList)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.CUSTOM_FOODS, uid),
        JSON.stringify(customFoods)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.NUTRITION_NOTIFICATIONS, uid),
        JSON.stringify(nutritionNotifPrefs)
      );
      localStorage.setItem(
        getAccountScopedStorageKey(STORAGE_KEYS.EXERCISE_PREFERENCES, uid),
        JSON.stringify(exercisePreferences)
      );
    } catch {
      // Storage quota safeguard
    }

    if (sessionToken) {
      fetch('/api/account/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          accountData: {
            assessment,
            plan,
            sessions,
            measurements,
            photosCount: photos.length,
            nutritionAssessment,
            nutritionalTargets,
            foodLogs,
            hydrationLogs,
            exercisePreferences,
          },
        }),
      }).catch(() => {});
    }
  }, [
    isAtWelcomeScreen,
    activeAccount,
    sessionToken,
    assessment,
    plan,
    sessions,
    measurements,
    photos,
    notificationPrefs,
    avatarUrl,
    nutritionAssessment,
    nutritionalTargets,
    mealPlan,
    foodLogs,
    hydrationLogs,
    shoppingList,
    customFoods,
    nutritionNotifPrefs,
    exercisePreferences,
  ]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setFirebaseUser(user);
    });
    return unsub;
  }, []);

  // Background Scheduled Notification Checker (Android / PWA Service Worker for Training + Nutrition)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
        2,
        '0'
      )}`;
      if (now.getSeconds() >= 15) return;

      if (
        notificationPrefs.enabled &&
        notificationPrefs.categories.workoutReminder &&
        hhmm === notificationPrefs.trainingTime
      ) {
        const tmpl = NOTIFICATION_TEMPLATES.workoutReminder;
        dispatchNativeNotification(tmpl.title, tmpl.body, 'scheduled-workout-reminder');
      }

      if (nutritionNotifPrefs.enabled) {
        if (
          nutritionNotifPrefs.categories.breakfastReminder &&
          hhmm === nutritionNotifPrefs.breakfastTime
        ) {
          const tmpl = NUTRITION_NOTIFICATION_TEMPLATES.breakfastReminder;
          dispatchNativeNotification(tmpl.title, tmpl.body, 'scheduled-breakfast-reminder');
        }
        if (
          nutritionNotifPrefs.categories.lunchReminder &&
          hhmm === nutritionNotifPrefs.lunchTime
        ) {
          const tmpl = NUTRITION_NOTIFICATION_TEMPLATES.lunchReminder;
          dispatchNativeNotification(tmpl.title, tmpl.body, 'scheduled-lunch-reminder');
        }
        if (
          nutritionNotifPrefs.categories.dinnerReminder &&
          hhmm === nutritionNotifPrefs.dinnerTime
        ) {
          const tmpl = NUTRITION_NOTIFICATION_TEMPLATES.dinnerReminder;
          dispatchNativeNotification(tmpl.title, tmpl.body, 'scheduled-dinner-reminder');
        }
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [notificationPrefs, nutritionNotifPrefs]);

  const handleCompleteAssessment = async (completedAssessment: UserAssessment) => {
    const newPlan = generatePersonalizedPlan(completedAssessment, sessions, 1.0, exercisePreferences);

    // Sync initial measurement entry if updated
    const initialMeasEntry: BodyMeasurementEntry = {
      id: `meas-${Date.now()}`,
      dateStr: completedAssessment.completedAt,
      weightKg: completedAssessment.currentWeightKg,
      ...completedAssessment.initialMeasurements,
    };

    // Sync nutrition targets & meal plan with updated user assessment
    const updatedTargets = calculateNutritionalTargets(completedAssessment, nutritionAssessment);
    const updatedMealPlan = generateWeeklyMealPlan(
      completedAssessment,
      nutritionAssessment,
      updatedTargets,
      newPlan
    );

    setAssessment(completedAssessment);
    setPlan(newPlan);
    setNutritionalTargets(updatedTargets);
    setMealPlan(updatedMealPlan);
    setShoppingList(generateSmartShoppingList(updatedMealPlan, 7));
    setMeasurements((prev) => {
      const filtered = prev.filter((m) => m.dateStr !== initialMeasEntry.dateStr);
      return [...filtered, initialMeasEntry];
    });
    setHasCompletedOnboarding(true);
    setShowAssessmentModal(false);
    localStorage.setItem(
      getAccountScopedStorageKey(STORAGE_KEYS.HAS_COMPLETED_ASSESSMENT, activeAccount.userId),
      'true'
    );
    setActiveAccount((prev) => ({
      ...prev,
      name: completedAssessment.name,
    }));

    // Call Gemini server-side endpoint to enrich AI initial diagnosis
    try {
      const response = await fetch('/api/ai/evaluate-and-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assessment: completedAssessment,
          generatedPlanSummary: {
            planName: newPlan.planName,
            splitType: newPlan.splitType,
            daysCount: completedAssessment.daysPerWeek,
          },
        }),
      });
      if (response.ok) {
        const aiDiag = await response.json();
        if (aiDiag.diagnosisSummary) {
          setPlan((prev) => ({
            ...prev,
            aiDiagnosisSummary: `${aiDiag.diagnosisSummary} ${aiDiag.weeklyFocusTip || ''}`,
            progressionRule: aiDiag.progressionStrategy || prev.progressionRule,
          }));
        }
      }
    } catch {
      // Deterministic diagnosis already populated
    }

    if (firebaseUser) {
      await syncProfileToFirestore(completedAssessment, newPlan);
    }
  };

  const handleSaveNutritionAssessment = (updatedNutriAssessment: NutritionAssessment) => {
    const nextTargets = calculateNutritionalTargets(assessment, updatedNutriAssessment);
    const nextMealPlan = generateWeeklyMealPlan(
      assessment,
      updatedNutriAssessment,
      nextTargets,
      plan
    );
    setNutritionAssessment(updatedNutriAssessment);
    setNutritionalTargets(nextTargets);
    setMealPlan(nextMealPlan);
    setShoppingList(generateSmartShoppingList(nextMealPlan, 7));
    setShowNutritionAssessmentModal(false);
  };

  const handleUpdateNutritionalTargets = (override: {
    activeReferenceMode?: NutritionalTargets['activeReferenceMode'];
    customCalories?: number;
    customProteinG?: number;
    customCarbsG?: number;
    customFatG?: number;
  }) => {
    const nextTargets = calculateNutritionalTargets(assessment, nutritionAssessment, override);
    const nextMealPlan = generateWeeklyMealPlan(
      assessment,
      nutritionAssessment,
      nextTargets,
      plan
    );
    setNutritionalTargets(nextTargets);
    setMealPlan((prev) => ({
      ...nextMealPlan,
      adaptationHistory: prev.adaptationHistory,
    }));
    setShoppingList(generateSmartShoppingList(nextMealPlan, 7));
  };

  const handleLogHydration = (amountMl: number, note?: string) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const timeStr = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setHydrationLogs((prev) => {
      const existing = prev.find((h) => h.dateStr === todayStr);
      if (existing) {
        return prev.map((h) =>
          h.dateStr === todayStr
            ? {
                ...h,
                consumedMl: h.consumedMl + amountMl,
                entries: [
                  ...h.entries,
                  { id: `hyd_${Date.now()}`, timeStr, amountMl, note },
                ],
              }
            : h
        );
      }
      return [
        ...prev,
        {
          dateStr: todayStr,
          consumedMl: amountMl,
          entries: [{ id: `hyd_${Date.now()}`, timeStr, amountMl, note }],
        },
      ];
    });
  };

  const handleSaveWorkoutSession = async (session: WorkoutSessionLog) => {
    const nextSessions = [...sessions, session];
    setSessions(nextSessions);

    // Recalculate personalized exercise prescriptions based on newly logged session & nutrition energy availability
    const todayStr = new Date().toISOString().slice(0, 10);
    const intake = summarizeDailyIntake(foodLogs, todayStr);
    const targetKcal = Math.max(1200, nutritionalTargets.targetCalories);
    const energyRatio = intake.calories > 0 ? intake.calories / targetKcal : 1.0;

    const recalibratedPlan = generatePersonalizedPlan(
      assessment,
      nextSessions,
      energyRatio,
      exercisePreferences
    );
    setPlan((prev) => ({
      ...recalibratedPlan,
      weekNumber: prev.weekNumber,
      adaptationHistory: prev.adaptationHistory,
    }));

    if (notificationPrefs.enabled && notificationPrefs.categories.goalReachedAlerts) {
      const tmpl = NOTIFICATION_TEMPLATES.goalReachedAlerts;
      dispatchNativeNotification(
        tmpl.title,
        `Sesión completada: ${session.workoutName} (${session.totalVolumeKg} kg levantados).`
      );
    }
    if (firebaseUser) {
      await syncWorkoutSessionToFirestore(session);
    }
  };

  const handleAddMeasurement = async (entry: BodyMeasurementEntry) => {
    const updatedUserAssessment = {
      ...assessment,
      currentWeightKg: entry.weightKg,
    };
    setMeasurements((prev) => [...prev, entry]);
    setAssessment(updatedUserAssessment);
    // Keep nutritional targets synchronized with latest weight
    setNutritionalTargets((prevTargets) =>
      calculateNutritionalTargets(updatedUserAssessment, nutritionAssessment, {
        activeReferenceMode: prevTargets.activeReferenceMode,
      })
    );
    if (firebaseUser) {
      await syncMeasurementToFirestore(entry);
    }
  };

  const handleAddPhoto = (photo: ProgressPhotoEntry) => {
    setPhotos((prev) => [...prev, photo]);
  };

  const handleApplyPlanAdaptation = async (
    adaptation: DefinitiveAIAnalysis['proposedPlanAdaptation'],
    hasFatigueOrPain: boolean
  ) => {
    const adapted = applyIntelligentPlanAdaptation(plan, adaptation, hasFatigueOrPain);
    setPlan(adapted);
    if (firebaseUser) {
      await syncProfileToFirestore(assessment, adapted);
    }
  };

  const handleAcceptPlanExercise = (dayId: string, slotIndex: number, exerciseId: string) => {
    setExercisePreferences((prev) => recordAcceptedExercise(prev, dayId, slotIndex, exerciseId));
  };

  const handleSubstitutePlanExercise = async (params: {
    dayId: string;
    slotIndex: number;
    replacementExercise: ExerciseDefinition;
    reason: SubstitutionReason;
    customNote?: string;
    aiExplanation?: string;
  }) => {
    const { updatedPlan, updatedPreferences } = applyTargetedSlotSubstitution({
      plan,
      dayId: params.dayId,
      slotIndex: params.slotIndex,
      replacementExercise: params.replacementExercise,
      reason: params.reason,
      assessment,
      preferences: exercisePreferences,
      sessions,
      customNote: params.customNote,
      aiExplanation: params.aiExplanation,
    });
    setPlan(updatedPlan);
    setExercisePreferences(updatedPreferences);
    if (firebaseUser) {
      await syncProfileToFirestore(assessment, updatedPlan);
    }
  };

  const handleSignInGoogle = async () => {
    try {
      const user = await signInWithGoogleAccount();
      setActiveAccount((prev) => ({
        ...prev,
        userId: user.uid,
        name: user.displayName || prev.name,
        email: user.email || prev.email,
        authMethod: 'google',
      }));
      await syncProfileToFirestore(assessment, plan);
      setCloudSyncMessage('Sesión iniciada y perfil sincronizado con Firebase Firestore.');
    } catch (err: unknown) {
      setCloudSyncMessage(
        `Aviso de autenticación: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  const handleSignOutGoogle = async () => {
    await signOutAccount();
    setCloudSyncMessage('Sesión cerrada. Tus datos siguen guardados localmente en el dispositivo.');
  };

  const handleSyncNowToCloud = async () => {
    try {
      await syncProfileToFirestore(assessment, plan);
      const lastSession = sessions[sessions.length - 1];
      if (lastSession) {
        await syncWorkoutSessionToFirestore(lastSession);
      }
      const lastMeas = measurements[measurements.length - 1];
      if (lastMeas) {
        await syncMeasurementToFirestore(lastMeas);
      }
      setCloudSyncMessage(
        `Copia de seguridad sincronizada en Firebase (${new Date().toLocaleTimeString('es-ES')}).`
      );
    } catch (err: unknown) {
      setCloudSyncMessage(
        `Error de sincronización: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  // ---------------------------------------------------------------------------
  // GESTIÓN DE CUENTA PERSONAL: ELIMINAR CUENTA DEFINITIVAMENTE (SECCIONES 4 Y 5)
  // ---------------------------------------------------------------------------
  const handleExecuteDeleteAccount = async (params: {
    password: string;
    confirmationPhrase: string;
  }) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (sessionToken) {
      headers.Authorization = `Bearer ${sessionToken}`;
    }

    // 1. Wait for backend deletion confirmation before declaring account deleted
    const response = await fetch('/api/account/delete', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        userId: activeAccount.userId,
        password: params.password,
        confirmationPhrase: params.confirmationPhrase,
        authMethod: activeAccount.authMethod,
      }),
    });

    const data = await response.json();
    if (!response.ok || !data.confirmed) {
      throw new Error(
        data.error || 'El servidor no pudo confirmar la eliminación de la cuenta.'
      );
    }

    // 2. Delete all associated cloud Firestore documents & Firebase Auth session if connected
    if (firebaseUser) {
      await deleteAllUserCloudData();
    }

    // 3. Purge all local storage keys, sessionStorage, and browser caches for this account
    try {
      purgeAccountStorageKeys(localStorage, activeAccount.userId);
      sessionStorage.clear();
      if (typeof window !== 'undefined' && 'caches' in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
      }
    } catch {
      // Storage cleanup safeguard
    }

    // 4. Revoke in-memory session token, close modals, and redirect to Welcome Screen
    setSessionToken(null);
    setIsAICoachOpen(false);
    setShowAssessmentModal(false);
    setShowNutritionAssessmentModal(false);
    setDeletionReceipt({
      operationId: data.operationId,
      deletedAt: data.deletedAt,
      backupRetentionNotice: data.backupRetentionNotice,
    });
    setIsAtWelcomeScreen(true);

    return {
      confirmed: true,
      operationId: data.operationId,
      deletedAt: data.deletedAt,
      backupRetentionNotice: data.backupRetentionNotice,
    };
  };

  // ---------------------------------------------------------------------------
  // GESTIÓN DE CUENTA PERSONAL: CREAR NUEVA CUENTA DESDE CERO (SECCIONES 6 Y 7)
  // ---------------------------------------------------------------------------
  const handleExecuteCreateNewAccount = async (input: RegistrationInput) => {
    // 1. Register new account on backend (cryptographic scrypt hash + unique userId + session token)
    const response = await fetch('/api/account/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const data = await response.json();
    if (!response.ok || !data.userId) {
      throw new Error(data.error || 'No se pudo registrar la nueva cuenta.');
    }

    // 2. Ensure any previous local session keys are cleared and isolated from the new userId
    try {
      if (firebaseUser) {
        await signOutAccount();
      }
      purgeAccountStorageKeys(localStorage, activeAccount.userId);
      sessionStorage.clear();
    } catch {
      // Safeguard
    }

    // 3. Initialize 100% clean zero-carryover state for the brand-new account
    const blank = createBlankAccountState(data.userId, data.name, data.email);
    const newAccountMeta: ActiveAccountMeta = {
      userId: data.userId,
      name: data.name,
      email: data.email,
      authMethod: 'email_password',
      createdAt: data.createdAt || new Date().toISOString(),
    };

    setSessionToken(data.token || null);
    setActiveAccount(newAccountMeta);
    setAssessment(blank.assessment);
    setPlan(blank.plan);
    setSessions(blank.sessions); // []
    setMeasurements(blank.measurements); // []
    setPhotos(blank.photos); // []
    setNotificationPrefs(blank.notificationPrefs);
    setAvatarUrl(blank.avatarUrl);
    setNutritionAssessment(blank.nutritionAssessment);
    setNutritionalTargets(blank.nutritionalTargets);
    setMealPlan(blank.mealPlan);
    setFoodLogs(blank.foodLogs); // []
    setHydrationLogs(blank.hydrationLogs); // []
    setShoppingList(blank.shoppingList);
    setCustomFoods(blank.customFoods); // []
    setNutritionNotifPrefs(blank.nutritionNotifPrefs);
    setExercisePreferences(blank.exercisePreferences);

    // 4. Reset AI Coach conversation memory and launch Initial Assessment as first-time user
    setAccountInstanceKey((prev) => prev + 1);
    setDeletionReceipt(null);
    setIsAtWelcomeScreen(false);
    setHasCompletedOnboarding(false);
    setActiveTab('ENTRENAMIENTO');
    setShowAssessmentModal(true);
  };

  const todayNutritionSummary = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const intake = summarizeDailyIntake(foodLogs, todayStr);
    const hyd = hydrationLogs.find((h) => h.dateStr === todayStr)?.consumedMl ?? 0;
    return {
      calories: intake.calories,
      proteinG: intake.proteinG,
      carbsG: intake.carbsG,
      fatG: intake.fatG,
      fiberG: intake.fiberG,
      hydrationMl: hyd,
    };
  }, [foodLogs, hydrationLogs]);

  const [progressInitialSection, setProgressInitialSection] = useState<
    'ejercicios' | 'musculos' | 'fotos' | 'medidas' | 'historial'
  >('ejercicios');

  if (isAtWelcomeScreen) {
    return (
      <ErrorBoundary>
        <WelcomeAccountScreen
          deletionReceipt={deletionReceipt}
          onCreateNewAccount={handleExecuteCreateNewAccount}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#090A0F] text-[#F8FAFC] flex flex-col pb-24">
        {/* Minimalist Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-8 bg-[#090A0F]/90 backdrop-blur-md border-b border-white/8 flex items-center justify-between gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('ENTRENAMIENTO');
            }}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <span>KINETIX</span>
            <span className="text-[#CCFF00]">IA</span>
          </a>

          <nav
            aria-label="Navegación superior"
            className="hidden md:flex items-center gap-8 text-xs font-semibold"
          >
            {(['ENTRENAMIENTO', 'PROGRESO', 'PERFIL'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab
                    ? 'text-[#CCFF00] border-b-2 border-[#CCFF00]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAiCoachPrompt(undefined);
                setIsAICoachOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/10 text-slate-200 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-[#CCFF00]" />
              <span>Entrenador IA</span>
            </button>
          </div>
        </header>

        {/* Offline Connectivity Indicator */}
        {!isOnline && (
          <div className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-xs text-slate-200 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Modo sin conexión activo — Tus entrenamientos y registros funcionan localmente.
            </span>
          </div>
        )}

        {/* MAIN VIEWPORT CONTAINER */}
        <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6">
          {activeTab === 'ENTRENAMIENTO' && (
            <WorkoutView
              assessment={assessment}
              plan={plan}
              sessions={sessions}
              exercisePreferences={exercisePreferences}
              onSaveSession={handleSaveWorkoutSession}
              onInspectExercise={(ex) => setInspectedExercise(ex)}
              onAcceptPlanExercise={handleAcceptPlanExercise}
              onSubstitutePlanExercise={handleSubstitutePlanExercise}
              onOpenAICoach={(prompt) => {
                setAiCoachPrompt(prompt);
                setIsAICoachOpen(true);
              }}
              onOpenAssessment={() => setShowAssessmentModal(true)}
              onOpenNutrition={() => setActiveTab('NUTRICIÓN')}
            />
          )}

          {activeTab === 'NUTRICIÓN' && (
            <NutritionView
              userAssessment={assessment}
              trainingPlan={plan}
              sessions={sessions}
              measurements={measurements}
              nutritionAssessment={nutritionAssessment}
              nutritionalTargets={nutritionalTargets}
              mealPlan={mealPlan}
              foodLogs={foodLogs}
              hydrationLogs={hydrationLogs}
              shoppingList={shoppingList}
              customFoods={customFoods}
              nutritionNotifPrefs={nutritionNotifPrefs}
              onOpenNutritionAssessment={() => setShowNutritionAssessmentModal(true)}
              onUpdateTargets={handleUpdateNutritionalTargets}
              onUpdateMealPlan={setMealPlan}
              onAddFoodLog={(entry) => setFoodLogs((prev) => [...prev, entry])}
              onDeleteFoodLog={(id) =>
                setFoodLogs((prev) => prev.filter((item) => item.id !== id))
              }
              onLogHydration={handleLogHydration}
              onUpdateShoppingList={setShoppingList}
              onAddCustomFood={(food) => setCustomFoods((prev) => [...prev, food])}
              onUpdateNutritionNotifPrefs={setNutritionNotifPrefs}
              onOpenAICoachWithPrompt={(prompt) => {
                setAiCoachPrompt(prompt);
                setIsAICoachOpen(true);
              }}
            />
          )}

          {activeTab === 'PROGRESO' && (
            <ProgressView
              assessment={assessment}
              plan={plan}
              sessions={sessions}
              measurements={measurements}
              photos={photos}
              onAddMeasurement={handleAddMeasurement}
              onAddPhoto={handleAddPhoto}
              initialSection={progressInitialSection}
            />
          )}

          {activeTab === 'PERFIL' && (
            <ProfileView
              assessment={assessment}
              plan={plan}
              sessions={sessions}
              avatarUrl={avatarUrl}
              onUpdateAvatar={setAvatarUrl}
              onUpdateAssessment={(updated) => {
                const updatedPlan = generatePersonalizedPlan(updated, sessions, 1.0, exercisePreferences);
                const updatedTargets = calculateNutritionalTargets(
                  updated,
                  nutritionAssessment
                );
                setAssessment(updated);
                setPlan(updatedPlan);
                setNutritionalTargets(updatedTargets);
              }}
              onOpenFullAssessmentWizard={() => setShowAssessmentModal(true)}
              notificationPrefs={notificationPrefs}
              onUpdateNotificationPrefs={setNotificationPrefs}
              firebaseUser={firebaseUser}
              onSignInGoogle={handleSignInGoogle}
              onSignOutGoogle={handleSignOutGoogle}
              onSyncNowToCloud={handleSyncNowToCloud}
              cloudSyncMessage={cloudSyncMessage}
              onOpenNutrition={() => setActiveTab('NUTRICIÓN')}
              onNavigateToProgressSection={(section) => {
                setProgressInitialSection(section);
                setActiveTab('PROGRESO');
              }}
              activeAccount={activeAccount}
              onExecuteDeleteAccount={handleExecuteDeleteAccount}
              onExecuteCreateNewAccount={handleExecuteCreateNewAccount}
            />
          )}
        </main>

        {/* SECTION 4: CIRCULAR FLOATING LIME-GREEN AI BUTTON */}
        <button
          type="button"
          onClick={() => {
            setAiCoachPrompt(undefined);
            setIsAICoachOpen(true);
          }}
          aria-label="Abrir Entrenador Personal IA"
          title="Entrenador Personal IA"
          className="fixed bottom-24 right-5 sm:right-8 z-40 w-13 h-13 rounded-full bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] shadow-2xl shadow-black/80 flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
        >
          <Bot className="w-6 h-6 stroke-[2.2]" />
        </button>

        {/* SECTION 4: FLOATING BOTTOM NAVIGATION BAR WITH STRICTLY 3 SECTIONS (ENTRENAMIENTO | PROGRESO | PERFIL) */}
        <div className="fixed bottom-4 left-0 right-0 z-40 px-4 pointer-events-none">
          <nav
            aria-label="Navegación principal inferior"
            className="pointer-events-auto max-w-md mx-auto h-15 rounded-2xl bg-[#13151C]/95 backdrop-blur-xl border border-white/10 shadow-2xl grid grid-cols-3 items-center px-2"
          >
            <button
              type="button"
              onClick={() => setActiveTab('ENTRENAMIENTO')}
              className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                activeTab === 'ENTRENAMIENTO' || activeTab === 'NUTRICIÓN'
                  ? 'text-[#CCFF00]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Dumbbell className="w-5 h-5" />
              <span className="text-[10px] font-bold tracking-wider mt-1">
                ENTRENAMIENTO
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PROGRESO')}
              className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                activeTab === 'PROGRESO'
                  ? 'text-[#CCFF00]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-5 h-5" />
              <span className="text-[10px] font-bold tracking-wider mt-1">
                PROGRESO
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PERFIL')}
              className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors cursor-pointer ${
                activeTab === 'PERFIL'
                  ? 'text-[#CCFF00]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span className="text-[10px] font-bold tracking-wider mt-1">
                PERFIL
              </span>
            </button>
          </nav>
        </div>

        {/* MANDATORY INITIAL ASSESSMENT MODAL */}
        {showAssessmentModal && (
          <InitialAssessmentModal
            initialValue={assessment}
            onComplete={handleCompleteAssessment}
            onCancel={hasCompletedOnboarding ? () => setShowAssessmentModal(false) : undefined}
            onLoadDemoProfile={() => {
              setHasCompletedOnboarding(true);
              setShowAssessmentModal(false);
              localStorage.setItem(
                getAccountScopedStorageKey(
                  STORAGE_KEYS.HAS_COMPLETED_ASSESSMENT,
                  activeAccount.userId
                ),
                'true'
              );
            }}
          />
        )}

        {/* INITIAL NUTRITION ASSESSMENT MODAL */}
        {showNutritionAssessmentModal && (
          <NutritionAssessmentModal
            userAssessment={assessment}
            initialNutritionAssessment={nutritionAssessment}
            onSaveAndGeneratePlan={handleSaveNutritionAssessment}
            onClose={() => setShowNutritionAssessmentModal(false)}
          />
        )}

        {/* EXERCISE BIOMECHANICAL VIDEO & TECHNICAL SHEET MODAL */}
        <ExerciseDetailModal
          exercise={inspectedExercise}
          onClose={() => setInspectedExercise(null)}
        />

        {/* FLOATING AI COACH & NUTRITIONIST + DEFINITIVE ANALYSIS MODAL */}
        <AICoachModal
          key={accountInstanceKey}
          isOpen={isAICoachOpen}
          onClose={() => setIsAICoachOpen(false)}
          initialTab={aiCoachPrompt ? 'chat' : 'analysis'}
          initialPrompt={aiCoachPrompt}
          assessment={assessment}
          plan={plan}
          sessions={sessions}
          measurements={measurements}
          photos={photos}
          nutritionAssessment={nutritionAssessment}
          nutritionalTargets={nutritionalTargets}
          todayNutritionSummary={todayNutritionSummary}
          onApplyPlanAdaptation={handleApplyPlanAdaptation}
        />
      </div>
    </ErrorBoundary>
  );
}
