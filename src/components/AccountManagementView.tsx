import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  UserPlus,
} from 'lucide-react';
import {
  ActiveAccountMeta,
  AFFECTED_ACCOUNT_DATA_CATEGORIES,
  RegistrationInput,
  validateDeletionVerification,
  validateRegistrationInput,
} from '../utils/accountEngine';

export type AccountManagementScreenMode =
  | 'menu'
  | 'delete_confirm'
  | 'create_new';

interface AccountManagementViewProps {
  activeAccount: ActiveAccountMeta;
  initialMode?: AccountManagementScreenMode;
  onBackToProfile: () => void;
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

export const AccountManagementView: React.FC<AccountManagementViewProps> = ({
  activeAccount,
  initialMode = 'menu',
  onBackToProfile,
  onExecuteDeleteAccount,
  onExecuteCreateNewAccount,
}) => {
  const [screenMode, setScreenMode] = useState<AccountManagementScreenMode>(initialMode);

  // Delete confirmation state
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmationPhrase, setConfirmationPhrase] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Create new account state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regError, setRegError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);

    const validation = validateDeletionVerification({
      authMethod: activeAccount.authMethod,
      passwordInput: deletePassword,
      confirmationPhrase,
    });

    if (!validation.valid) {
      setDeleteError(validation.error || 'Verifica los campos de confirmación.');
      return;
    }

    setIsDeleting(true);
    try {
      await onExecuteDeleteAccount({
        password: deletePassword,
        confirmationPhrase,
      });
    } catch (err: unknown) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la eliminación de la cuenta.'
      );
      setIsDeleting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    const input: RegistrationInput = {
      name: regName,
      email: regEmail,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    };

    const validation = validateRegistrationInput(input);
    if (!validation.valid) {
      setRegError(validation.error || 'Revisa los datos ingresados.');
      return;
    }

    setIsRegistering(true);
    try {
      await onExecuteCreateNewAccount(input);
    } catch (err: unknown) {
      setRegError(
        err instanceof Error ? err.message : 'No se pudo registrar la nueva cuenta.'
      );
      setIsRegistering(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 1. PANTALLA PRINCIPAL DE GESTIÓN DE CUENTA (SECCIÓN 3: ÚNICAMENTE DOS OPCIONES)
  // ---------------------------------------------------------------------------
  if (screenMode === 'menu') {
    return (
      <div className="max-w-2xl mx-auto pb-28 space-y-6 animate-fadeIn">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToProfile}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400" />
            Volver a Perfil
          </button>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#13151C] border border-white/8 text-xs text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#CCFF00]" />
            <span>Privacidad y Seguridad</span>
          </div>
        </div>

        <div className="space-y-1.5 px-1">
          <h1 className="text-2xl font-bold text-white tracking-tight">
            GESTIÓN DE CUENTA
          </h1>
          <p className="text-xs text-slate-400">
            Administra la titularidad de tu perfil actual ({activeAccount.name}) o inicia una experiencia completamente independiente.
          </p>
        </div>

        {/* Strictly the two requested primary options */}
        <div className="space-y-4 pt-1">
          {/* OPCIÓN 1: ELIMINAR MI CUENTA */}
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setDeletePassword('');
              setConfirmationPhrase('');
              setScreenMode('delete_confirm');
            }}
            className="w-full p-6 rounded-3xl bg-[#13151C] hover:bg-[#181B24] border border-white/8 hover:border-rose-500/30 transition-all text-left flex items-center justify-between gap-5 group cursor-pointer"
          >
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-[#090A0F] border border-white/8 group-hover:border-rose-500/40 flex items-center justify-center text-slate-300 group-hover:text-rose-400 shrink-0 transition-colors">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <span className="text-sm font-bold tracking-wide text-white group-hover:text-rose-400 transition-colors block">
                  ELIMINAR MI CUENTA
                </span>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Elimina tu cuenta y toda la información personal asociada de forma definitiva.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-white shrink-0 transition-colors" />
          </button>

          {/* OPCIÓN 2: CREAR NUEVA CUENTA */}
          <button
            type="button"
            onClick={() => {
              setRegError(null);
              setRegName('');
              setRegEmail('');
              setRegPassword('');
              setRegConfirmPassword('');
              setScreenMode('create_new');
            }}
            className="w-full p-6 rounded-3xl bg-[#13151C] hover:bg-[#181B24] border border-white/8 hover:border-[#CCFF00]/40 transition-all text-left flex items-center justify-between gap-5 group cursor-pointer"
          >
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-[#CCFF00]/12 border border-[#CCFF00]/30 flex items-center justify-center text-[#CCFF00] shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <span className="text-sm font-bold tracking-wide text-white group-hover:text-[#CCFF00] transition-colors block">
                  CREAR NUEVA CUENTA
                </span>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Comienza nuevamente con una cuenta completamente nueva y una experiencia desde cero.
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-[#CCFF00] shrink-0 transition-colors" />
          </button>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. PANTALLA DE CONFIRMACIÓN Y VERIFICACIÓN DE ELIMINACIÓN (SECCIONES 4 Y 5)
  // ---------------------------------------------------------------------------
  if (screenMode === 'delete_confirm') {
    return (
      <div className="max-w-2xl mx-auto pb-28 space-y-6 animate-fadeIn">
        <button
          type="button"
          onClick={() => setScreenMode('menu')}
          disabled={isDeleting}
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4 text-slate-400" />
          Volver a Gestión de Cuenta
        </button>

        <form
          onSubmit={handleConfirmDelete}
          className="p-6 sm:p-8 rounded-3xl bg-[#13151C] border border-white/8 space-y-6"
        >
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/12 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-white tracking-tight">
                ¿Estás seguro de que deseas eliminar tu cuenta?
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Esta operación es permanente e irreversible. Se eliminarán del servidor, la nube y este dispositivo todos los registros asociados a <span className="text-slate-200 font-semibold">{activeAccount.name}</span>:
              </p>
            </div>
          </div>

          {/* Lista de las 13 categorías de información afectada */}
          <div className="p-5 rounded-2xl bg-[#090A0F] border border-white/6 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Información que se eliminará definitivamente
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {AFFECTED_ACCOUNT_DATA_CATEGORIES.map((category) => (
                <li
                  key={category}
                  className="flex items-center gap-2.5 text-xs text-slate-300"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                  <span>{category}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Verificación de identidad previa a la eliminación */}
          <div className="space-y-4 pt-1">
            {activeAccount.authMethod === 'email_password' && (
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">
                  Verifica tu identidad ingresando tu contraseña actual
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Contraseña de tu cuenta"
                    autoComplete="current-password"
                    disabled={isDeleting}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Verificación de seguridad: escribe <span className="text-white font-bold font-mono-num">ELIMINAR</span> para confirmar
              </label>
              <input
                type="text"
                value={confirmationPhrase}
                onChange={(e) => setConfirmationPhrase(e.target.value)}
                placeholder="Escribe ELIMINAR"
                disabled={isDeleting}
                className="w-full px-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-rose-500 focus:outline-none text-sm font-mono-num text-white uppercase tracking-wider"
              />
            </div>
          </div>

          {deleteError && (
            <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
              {deleteError}
            </div>
          )}

          {/* Dos botones claros: CANCELAR y ELIMINAR DEFINITIVAMENTE */}
          <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setScreenMode('menu')}
              disabled={isDeleting}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#090A0F] hover:bg-white/5 border border-white/10 text-xs font-bold tracking-wider text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              CANCELAR
            </button>

            <button
              type="submit"
              disabled={isDeleting}
              className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold tracking-wider transition-colors cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? 'ELIMINANDO CUENTA...' : 'ELIMINAR DEFINITIVAMENTE'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. PANTALLA DE CREAR NUEVA CUENTA DESDE PERFIL (SECCIONES 6 Y 7)
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-2xl mx-auto pb-28 space-y-6 animate-fadeIn">
      <button
        type="button"
        onClick={() => setScreenMode('menu')}
        disabled={isRegistering}
        className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#13151C] hover:bg-[#1A1D26] border border-white/8 text-sm font-medium text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
      >
        <ArrowLeft className="w-4 h-4 text-slate-400" />
        Volver a Gestión de Cuenta
      </button>

      <form
        onSubmit={handleRegisterSubmit}
        className="p-6 sm:p-8 rounded-3xl bg-[#13151C] border border-white/8 space-y-6"
      >
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-[#CCFF00]/12 border border-[#CCFF00]/30 flex items-center justify-center text-[#CCFF00] shrink-0">
            <UserPlus className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white tracking-tight">
              CREAR NUEVA CUENTA
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Se generará un identificador único e independiente con estadísticas en cero, sin importar fotos, medidas ni entrenamientos previos, e iniciarás la evaluación inicial personalizada.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1.5">
              Nombre
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Tu nombre completo"
                disabled={isRegistering}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1.5">
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="atleta@correo.com"
                disabled={isRegistering}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  autoComplete="new-password"
                  disabled={isRegistering}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-300 block mb-1.5">
                Confirmación de contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  autoComplete="new-password"
                  disabled={isRegistering}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {regError && (
          <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
            {regError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => setScreenMode('menu')}
            disabled={isRegistering}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#090A0F] hover:bg-white/5 border border-white/10 text-xs font-bold tracking-wider text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            CANCELAR
          </button>

          <button
            type="submit"
            disabled={isRegistering}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] text-xs font-bold tracking-wider transition-colors cursor-pointer disabled:opacity-50"
          >
            {isRegistering ? 'CREANDO CUENTA...' : 'CREAR CUENTA Y COMENZAR EVALUACIÓN'}
          </button>
        </div>
      </form>
    </div>
  );
};

// ---------------------------------------------------------------------------
// PANTALLA INICIAL DE BIENVENIDA TRAS ELIMINACIÓN DE CUENTA (SECCIONES 5, 6 Y 8)
// ---------------------------------------------------------------------------
interface WelcomeAccountScreenProps {
  deletionReceipt: {
    operationId: string;
    deletedAt: string;
    backupRetentionNotice: string;
  } | null;
  onCreateNewAccount: (input: RegistrationInput) => Promise<void>;
}

export const WelcomeAccountScreen: React.FC<WelcomeAccountScreenProps> = ({
  deletionReceipt,
  onCreateNewAccount,
}) => {
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const input: RegistrationInput = {
      name,
      email,
      password,
      confirmPassword,
    };

    const validation = validateRegistrationInput(input);
    if (!validation.valid) {
      setError(validation.error || 'Verifica los campos del formulario.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onCreateNewAccount(input);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Error al registrar la nueva cuenta.'
      );
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090A0F] text-[#F8FAFC] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 text-2xl font-bold tracking-tight text-white">
            <span>KINETIX</span>
            <span className="text-[#CCFF00]">IA</span>
          </div>
          <p className="text-xs text-slate-400">
            Ecosistema Inteligente de Entrenamiento Personal y Nutrición Deportiva
          </p>
        </div>

        {/* Deletion Confirmation Banner if redirected after account deletion */}
        {deletionReceipt && (
          <div className="p-5 rounded-3xl bg-[#13151C] border border-white/10 space-y-2.5">
            <div className="flex items-center gap-2.5 text-[#CCFF00]">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span className="text-sm font-bold text-white">
                Cuenta eliminada definitivamente
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Tu cuenta anterior, historial de ejercicios, fotografías, medidas, registros nutricionales y memoria de la IA han sido eliminados y la sesión se ha cerrado de forma segura.
            </p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {deletionReceipt.backupRetentionNotice}
            </p>
            <p className="text-[11px] font-mono-num text-slate-500">
              Confirmación servidor: {deletionReceipt.operationId}
            </p>
          </div>
        )}

        {!showRegisterForm ? (
          <div className="p-7 rounded-3xl bg-[#13151C] border border-white/8 space-y-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#CCFF00]/12 border border-[#CCFF00]/30 flex items-center justify-center text-[#CCFF00] mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Bienvenido a KINETIX IA
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed max-w-md mx-auto">
                Comienza nuevamente con una cuenta completamente nueva y una experiencia personalizada desde cero.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowRegisterForm(true)}
              className="w-full min-h-[48px] px-6 py-3.5 rounded-2xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] font-bold text-xs tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>CREAR NUEVA CUENTA</span>
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-6 sm:p-8 rounded-3xl bg-[#13151C] border border-white/8 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Registro de Nueva Cuenta
              </h2>
              <p className="text-xs text-slate-400">
                Tu nuevo perfil comenzará 100% limpio y abrirá la evaluación inicial.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">
                  Nombre
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tu nombre completo"
                    disabled={isSubmitting}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-300 block mb-1.5">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="atleta@correo.com"
                    disabled={isSubmitting}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      autoComplete="new-password"
                      disabled={isSubmitting}
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    Confirmación de contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      autoComplete="new-password"
                      disabled={isSubmitting}
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#090A0F] border border-white/10 focus:border-[#CCFF00] focus:outline-none text-sm text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] px-6 py-3 rounded-2xl bg-[#CCFF00] hover:bg-[#d8ff33] text-[#090A0F] font-bold text-xs tracking-wider transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'REGISTRANDO CUENTA...' : 'CREAR CUENTA Y COMENZAR EVALUACIÓN'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
