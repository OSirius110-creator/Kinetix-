import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Calendar,
  Camera,
  ChevronRight,
  Cloud,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Ruler,
  Settings,
  Shield,
  Smartphone,
  Utensils,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  NotificationPreferences,
  UserAssessment,
  WeeklyTrainingPlan,
  WorkoutSessionLog,
} from '../types/fitness';
import {
  dispatchNativeNotification,
  NOTIFICATION_TEMPLATES,
  requestAndroidNotificationPermission,
} from '../services/notificationsService';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ProgressSubSection } from './ProgressView';
import { AccountManagementView } from './AccountManagementView';
import { ActiveAccountMeta, RegistrationInput } from '../utils/accountEngine';

interface ProfileViewProps {
  assessment: UserAssessment;
  plan: WeeklyTrainingPlan;
  sessions: WorkoutSessionLog[];
  avatarUrl: string;
  onUpdateAvatar: (dataUrl: string) => void;
  onUpdateAssessment: (updated: UserAssessment) => void;
  onOpenFullAssessmentWizard: () => void;
  notificationPrefs: NotificationPreferences;
  onUpdateNotificationPrefs: (prefs: NotificationPreferences) => void;
  firebaseUser: User | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSyncNowToCloud: () => Promise<void>;
  cloudSyncMessage: string | null;
  onOpenNutrition?: () => void;
  onNavigateToProgressSection?: (section: ProgressSubSection) => void;
  activeAccount: ActiveAccountMeta;
  onExecuteDeleteAccount: (params: {
    password: string;
    confirmationPhrase: string;
  }) => Promise<{
    confirmed: boolean;
    operationId: string;
    deletedAt: string;
    backupRetentionNotice: string;
  }>;
  onExecuteCreateNewAccount: (input: RegistrationInput) => Promise<void>;
}

const CATEGORY_LABELS: Record<keyof NotificationPreferences['categories'], string> = {
  workoutReminder: 'Recordatorio de entrenamiento programado',
  nextSessionAlert: 'Aviso de próxima sesión y preparación de cargas',
  restDayReminder: 'Recordatorio de descanso y recuperación muscular',
  pendingSessionAlert: 'Aviso de sesiones pendientes en la semana',
  measurementsReminder: 'Recordatorio de registrar medidas corporales',
  progressPhotoReminder: 'Recordatorio de fotografías de progreso',
  weeklySummary: 'Resumen semanal de volumen y rendimiento',
  motivationalMessages: 'Mensajes motivacionales basados en disciplina',
  goalReachedAlerts: 'Avisos de objetivos alcanzados y nuevos PRs',
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  assessment,
  plan,
  sessions,
  avatarUrl,
  onUpdateAvatar,
  onUpdateAssessment,
  onOpenFullAssessmentWizard,
  notificationPrefs,
  onUpdateNotificationPrefs,
  firebaseUser,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncNowToCloud,
  cloudSyncMessage,
  onOpenNutrition,
  onNavigateToProgressSection,
  activeAccount,
  onExecuteDeleteAccount,
  onExecuteCreateNewAccount,
}) => {
  const [subScreen, setSubScreen] = useState<'main' | 'goals' | 'settings' | 'account'>('main');
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Quick goals editing state
  const [weightInput, setWeightInput] = useState(assessment.currentWeightKg);
  const [targetWeightInput, setTargetWeightInput] = useState(assessment.targetWeightKg);
  const [daysInput, setDaysInput] = useState(assessment.daysPerWeek);
  const [durationInput, setDurationInput] = useState(assessment.minutesPerSession);

  // 3 horizontal column stats: Entrenamientos | Minutos | Volumen total
  const profileSummary = useMemo(() => {
    const completed = sessions.filter((s) => s.status === 'completed');
    const totalWorkouts = completed.length;
    const totalMinutes = completed.reduce((acc, s) => acc + s.durationMinutes, 0);
    const totalVolumeKg = completed.reduce((acc, s) => acc + s.totalVolumeKg, 0);
    return { totalWorkouts, totalMinutes, totalVolumeKg };
  }, [sessions]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateAvatar(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveQuickGoals = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAssessment({
      ...assessment,
      currentWeightKg: weightInput,
      targetWeightKg: targetWeightInput,
      daysPerWeek: daysInput,
      minutesPerSession: durationInput,
    });
    setSubScreen('main');
  };

  const handleEnableNotifications = async () => {
    const perm = await requestAndroidNotificationPermission();
    onUpdateNotificationPrefs({
      ...notificationPrefs,
      enabled: perm === 'granted',
    });
    setNotifFeedback(
      perm === 'granted'
        ? 'Notificaciones inteligentes activadas.'
        : 'Preferencias de avisos guardadas.'
    );
  };

  // SUB-SCREEN: OBJETIVOS FÍSICOS Y RECALIBRACIÓN IA
  if (subScreen === 'goals') {
    return (
      <div className="max-w-2xl mx-auto pb-28 space-y-6">
        <button
          type="button"
          onClick={() => setSubScreen('main')}
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-slate-400" />
          Volver a Perfil
        </button>

        <form
          onSubmit={handleSaveQuickGoals}
          className="p-6 rounded-3xl bg-[#13151C] border border-white/8 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">Objetivos y Parámetros</h2>
              <p className="text-xs text-slate-400">
                Al guardar, la IA recalculará tus cargas y distribución semanal
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFullAssessmentWizard}
              className="text-xs font-semibold text-[#CCFF00] hover:underline cursor-pointer"
            >
              Evaluación inicial completa →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">
                Peso actual (kg)
              </label>
              <input
                type="number"
                step="0.5"
                value={weightInput}
                onChange={(e) => setWeightInput(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090A0F] border border-white/10 text-sm font-mono-num text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1.5">
                Peso objetivo (kg)
              </label>
              <input
                type="number"
                step="0.5"
                value={targetWeightInput}
                onChange={(e) => setTargetWeightInput(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090A0F] border border-white/10 text-sm font-mono-num text-white"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1.5">
                Días por semana
              </label>
              <select
                value={daysInput}
                onChange={(e) => setDaysInput(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090A0F] border border-white/10 text-sm text-white"
              >
                {[2, 3, 4, 5, 6].map((d) => (
                  <option key={d} value={d}>
                    {d} días / semana
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1.5">
                Duración por sesión
              </label>
              <select
                value={durationInput}
                onChange={(e) => setDurationInput(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090A0F] border border-white/10 text-sm text-white"
              >
                {[30, 45, 60, 75, 90].map((m) => (
                  <option key={m} value={m}>
                    {m} minutos
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#CCFF00] text-[#090A0F] font-bold text-sm cursor-pointer"
            >
              Guardar y Recalcular Plan IA
            </button>
          </div>
        </form>
      </div>
    );
  }

  // SUB-SCREEN: CONFIGURACIÓN, NOTIFICACIONES Y SINCRONIZACIÓN
  if (subScreen === 'settings') {
    return (
      <div className="max-w-2xl mx-auto pb-28 space-y-6">
        <button
          type="button"
          onClick={() => setSubScreen('main')}
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-slate-400" />
          Volver a Perfil
        </button>

        {/* Cloud Sync & Account */}
        <div className="p-6 rounded-3xl bg-[#13151C] border border-white/8 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Cloud className="w-5 h-5 text-[#CCFF00]" />
              <div>
                <h3 className="text-base font-bold text-white">
                  Sincronización Cloud y Cuenta
                </h3>
                <p className="text-xs text-slate-400">
                  {firebaseUser
                    ? `Conectado como ${firebaseUser.email || firebaseUser.displayName}`
                    : 'Modo local activo · Inicia sesión para respaldo en la nube'}
                </p>
              </div>
            </div>

            {firebaseUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSyncNowToCloud}
                  className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/12 text-xs font-semibold text-white cursor-pointer"
                >
                  Sincronizar
                </button>
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 cursor-pointer"
                >
                  Salir
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] text-xs font-bold cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Conectar Google
              </button>
            )}
          </div>
          {cloudSyncMessage && (
            <p className="text-xs text-[#CCFF00]">{cloudSyncMessage}</p>
          )}
        </div>

        {/* PWA Android Installation */}
        <div className="p-5 rounded-3xl bg-[#13151C] border border-white/8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-[#CCFF00]" />
            <div>
              <h3 className="text-sm font-bold text-white">
                Aplicación Android (PWA Offline)
              </h3>
              <p className="text-xs text-slate-400">
                {isInstalled
                  ? 'Instalada en tu dispositivo'
                  : 'Acceso directo sin barra de navegador y soporte sin conexión'}
              </p>
            </div>
          </div>

          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={install}
              className="px-3.5 py-2 rounded-xl bg-[#CCFF00] text-[#090A0F] text-xs font-bold cursor-pointer"
            >
              Instalar
            </button>
          )}
        </div>

        {/* Notifications */}
        <div className="p-6 rounded-3xl bg-[#13151C] border border-white/8 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 text-[#CCFF00]" />
              <div>
                <h3 className="text-base font-bold text-white">
                  Notificaciones Inteligentes
                </h3>
                <p className="text-xs text-slate-400">
                  Horario preferido: {notificationPrefs.trainingTime}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleEnableNotifications}
              className="px-3.5 py-2 rounded-xl bg-[#CCFF00]/15 text-[#CCFF00] border border-[#CCFF00]/30 text-xs font-semibold cursor-pointer"
            >
              {notificationPrefs.enabled ? 'Activas ✓' : 'Activar'}
            </button>
          </div>

          {notifFeedback && <p className="text-xs text-[#CCFF00]">{notifFeedback}</p>}

          <div className="divide-y divide-white/6 pt-2">
            {(
              Object.keys(CATEGORY_LABELS) as Array<
                keyof NotificationPreferences['categories']
              >
            ).map((key) => (
              <div
                key={key}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <span className="text-slate-300">{CATEGORY_LABELS[key]}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const tpl = NOTIFICATION_TEMPLATES[key];
                      dispatchNativeNotification(tpl.title, tpl.body);
                      setNotifFeedback(`Notificación enviada: ${tpl.title}`);
                    }}
                    className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Probar
                  </button>
                  <input
                    type="checkbox"
                    checked={notificationPrefs.categories[key]}
                    onChange={(e) =>
                      onUpdateNotificationPrefs({
                        ...notificationPrefs,
                        categories: {
                          ...notificationPrefs.categories,
                          [key]: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#CCFF00] w-4 h-4 cursor-pointer"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* GESTIÓN DE CUENTA (Al final de las opciones de configuración) */}
        <button
          type="button"
          onClick={() => setSubScreen('account')}
          className="w-full p-5 rounded-3xl bg-[#13151C] hover:bg-[#181B24] border border-white/8 flex items-center justify-between transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-[#CCFF00]">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-wide text-white group-hover:text-[#CCFF00] transition-colors">
                GESTIÓN DE CUENTA
              </p>
              <p className="text-xs text-slate-400">
                Eliminar mi cuenta definitivamente o crear una nueva cuenta desde cero
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>
      </div>
    );
  }

  // SUB-SCREEN: GESTIÓN DE CUENTA PERSONAL (SECCIONES 1–11)
  if (subScreen === 'account') {
    return (
      <AccountManagementView
        activeAccount={activeAccount}
        onBackToProfile={() => setSubScreen('main')}
        onExecuteDeleteAccount={onExecuteDeleteAccount}
        onExecuteCreateNewAccount={onExecuteCreateNewAccount}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // MAIN PROFILE SCREEN (SECCIÓN 10 — REDISEÑO DE LA PANTALLA PERFIL)
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-2xl mx-auto pb-28 space-y-6">
      {/* Top Profile Header: Avatar, Name, Basic Info */}
      <div className="p-6 rounded-3xl bg-[#13151C] border border-white/8 flex flex-col sm:flex-row items-center gap-5">
        <label className="relative w-20 h-20 rounded-full overflow-hidden border-2 border-[#CCFF00]/60 bg-[#090A0F] shrink-0 cursor-pointer group">
          <img
            src={avatarUrl}
            alt={assessment.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
            <Camera className="w-5 h-5 text-white" />
          </div>
          <input
            type="file"
            accept="image/*"
            onChange={handleAvatarChange}
            className="hidden"
          />
        </label>

        <div className="text-center sm:text-left flex-1 space-y-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">
            {assessment.name}
          </h1>
          <p className="text-xs text-slate-300">
            {assessment.primaryGoal} · Nivel {assessment.experienceLevel}
          </p>
          <p className="text-xs text-slate-400 font-mono-num">
            {assessment.age} años · {assessment.heightCm} cm · {assessment.currentWeightKg} kg (Meta: {assessment.targetWeightKg} kg)
          </p>
        </div>
      </div>

      {/* Simple Summary in 3 Horizontal Columns: Entrenamientos | Minutos | Volumen total */}
      <div className="grid grid-cols-3 rounded-3xl bg-[#13151C] border border-white/8 divide-x divide-white/6 overflow-hidden">
        <div className="p-5 text-center">
          <span className="text-2xl font-bold font-mono-num text-white block">
            {profileSummary.totalWorkouts}
          </span>
          <span className="text-xs text-slate-400 mt-1 block">Entrenamientos</span>
        </div>

        <div className="p-5 text-center">
          <span className="text-2xl font-bold font-mono-num text-white block">
            {profileSummary.totalMinutes}
          </span>
          <span className="text-xs text-slate-400 mt-1 block">Minutos</span>
        </div>

        <div className="p-4 sm:p-5 text-center">
          <span className="text-lg sm:text-2xl font-bold font-mono-num text-[#CCFF00] block truncate">
            {Math.round(profileSummary.totalVolumeKg).toLocaleString('es-ES')} kg
          </span>
          <span className="text-xs text-slate-400 mt-1 block">Volumen total</span>
        </div>
      </div>

      {/* Clean Navigation List Below (Section 10 + GESTIÓN DE CUENTA al final) */}
      <div className="rounded-3xl bg-[#13151C] border border-white/8 divide-y divide-white/6 overflow-hidden">
        {onOpenNutrition && (
          <button
            type="button"
            onClick={onOpenNutrition}
            className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-[#CCFF00]/12 border border-[#CCFF00]/30 flex items-center justify-center text-[#CCFF00]">
                <Utensils className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white group-hover:text-[#CCFF00] transition-colors">
                  Nutrición Inteligente IA
                </p>
                <p className="text-xs text-slate-400">
                  Calorías, macronutrientes, menú semanal y lista de compras
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigateToProgressSection?.('historial')}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-slate-300">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Historial</p>
              <p className="text-xs text-slate-400">
                Calendario de sesiones completadas y cargas levantadas
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateToProgressSection?.('fotos')}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-slate-300">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                Fotografías de progreso
              </p>
              <p className="text-xs text-slate-400">
                Comparativa visual en 3 posiciones (Frente, Lado, Espalda)
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() => onNavigateToProgressSection?.('medidas')}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-slate-300">
              <Ruler className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Medidas corporales</p>
              <p className="text-xs text-slate-400">
                Seguimiento antropométrico de peso, torso, brazos y piernas
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() => setSubScreen('goals')}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-slate-300">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Objetivos</p>
              <p className="text-xs text-slate-400">
                Meta física, peso objetivo, equipamiento y recalibración IA
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() => setSubScreen('settings')}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-slate-300">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Configuración</p>
              <p className="text-xs text-slate-400">
                Notificaciones, sincronización Cloud y aplicación Android
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>

        <button
          type="button"
          onClick={() => setSubScreen('account')}
          className="w-full px-5 py-4 flex items-center justify-between hover:bg-white/[0.02] transition-colors text-left group cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#090A0F] border border-white/8 flex items-center justify-center text-[#CCFF00]">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white group-hover:text-[#CCFF00] transition-colors">
                GESTIÓN DE CUENTA
              </p>
              <p className="text-xs text-slate-400">
                Eliminar mi cuenta o crear una nueva cuenta desde cero
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white" />
        </button>
      </div>
    </div>
  );
};
