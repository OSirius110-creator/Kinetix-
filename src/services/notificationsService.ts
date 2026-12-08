import { NotificationPreferences } from '../types/fitness';
import { NutritionNotificationPreferences } from '../types/nutrition';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  permissionStatus:
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'default',
  trainingTime: '18:00',
  notificationDays: ['Lunes', 'Martes', 'Jueves', 'Viernes'],
  frequency: 'dias_entrenamiento',
  categories: {
    workoutReminder: true,
    nextSessionAlert: true,
    restDayReminder: true,
    pendingSessionAlert: true,
    measurementsReminder: true,
    progressPhotoReminder: true,
    weeklySummary: true,
    motivationalMessages: true,
    goalReachedAlerts: true,
  },
};

export const DEFAULT_NUTRITION_NOTIFICATION_PREFS: NutritionNotificationPreferences = {
  enabled: true,
  frequency: 'diaria',
  breakfastTime: '08:00',
  lunchTime: '14:00',
  dinnerTime: '21:00',
  hydrationIntervalHours: 2,
  mealPrepDay: 'Domingo',
  categories: {
    breakfastReminder: true,
    lunchReminder: true,
    dinnerReminder: true,
    hydrationReminder: true,
    foodLogReminder: true,
    weeklyEvaluationAlert: true,
    mealPrepReminder: true,
  },
};

export async function requestAndroidNotificationPermission(): Promise<'default' | 'granted' | 'denied'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  const result = await Notification.requestPermission();
  return result;
}

export async function dispatchNativeNotification(
  title: string,
  body: string,
  tag = 'kinetix-ai-notification'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return false;
  }

  // Prefer ServiceWorkerRegistration.showNotification for background Android delivery
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && 'showNotification' in registration) {
        await registration.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          vibrate: [180, 80, 180],
        } as NotificationOptions);
        return true;
      }
    } catch {
      // Fallback to standard Notification constructor
    }
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag,
    });
    return true;
  } catch {
    return false;
  }
}

export const NOTIFICATION_TEMPLATES: Record<
  keyof NotificationPreferences['categories'],
  { title: string; body: string }
> = {
  workoutReminder: {
    title: 'KINETIX AI · Hora de Entrenar',
    body: 'Tu sesión programada está lista. Mantén la sobrecarga progresiva hoy.',
  },
  nextSessionAlert: {
    title: 'Próxima Sesión Preparada',
    body: 'Revisa las cargas orientativas y vídeos biomecánicos antes de iniciar tu rutina.',
  },
  restDayReminder: {
    title: 'Recuperación Muscular Activa',
    body: 'Hoy es día de síntesis proteica y descanso. Prioriza hidratación y 8h de sueño.',
  },
  pendingSessionAlert: {
    title: 'Sesión Pendiente de la Semana',
    body: 'Tienes un entrenamiento pendiente para mantener tu consistencia semanal por encima del 85%.',
  },
  measurementsReminder: {
    title: 'Control Antropométrico Quincenal',
    body: 'Registra tus medidas corporales (pecho, cintura, brazos y piernas) en el módulo Progreso.',
  },
  progressPhotoReminder: {
    title: 'Seguimiento Visual de Progreso',
    body: 'Actualiza tus fotografías de frente, perfil y espalda para comparar tu evolución corporal.',
  },
  weeklySummary: {
    title: 'Resumen Semanal KINETIX AI',
    body: 'Tu balance semanal y el Análisis Definitivo IA están listos para revisión.',
  },
  motivationalMessages: {
    title: 'Disciplina y Biomecánica',
    body: 'Cada repetición ejecutada con control técnico te acerca a tu objetivo principal.',
  },
  goalReachedAlerts: {
    title: 'Nuevo Récord Personal Alcanzado',
    body: 'Has superado tu marca anterior manteniendo el rango de repeticiones objetivo.',
  },
};

export const NUTRITION_NOTIFICATION_TEMPLATES: Record<
  keyof NutritionNotificationPreferences['categories'],
  { title: string; body: string }
> = {
  breakfastReminder: {
    title: 'Nutrición IA · Hora del Desayuno',
    body: 'Inicia el día con tu aporte de proteínas y carbohidratos complejos planificados.',
  },
  lunchReminder: {
    title: 'Nutrición IA · Hora del Almuerzo',
    body: 'Recuerda incluir tu fuente de proteína magra, vegetales y carbohidratos según tu plan.',
  },
  dinnerReminder: {
    title: 'Nutrición IA · Hora de la Cena',
    body: 'Completa tus macronutrientes del día para optimizar la recuperación nocturna.',
  },
  hydrationReminder: {
    title: 'Hidratación Inteligente KINETIX AI',
    body: 'Registra un vaso de agua (+250 ml) para mantener tu equilibrio hídrico y rendimiento.',
  },
  foodLogReminder: {
    title: 'Registro Diario · Mi Alimentación',
    body: 'Registra tus comidas de hoy por biblioteca, código de barras o fotografía IA.',
  },
  weeklyEvaluationAlert: {
    title: 'Informe Semanal IA Disponible',
    body: 'Tu conclusión conjunta de entrenamiento, nutrición e hidratación está lista.',
  },
  mealPrepReminder: {
    title: 'Preparación Semanal de Comidas',
    body: 'Revisa tu Lista de Compras Inteligente y organiza tus ingredientes de la semana.',
  },
};
