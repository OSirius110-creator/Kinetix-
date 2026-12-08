import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, ShieldAlert, Sparkles } from 'lucide-react';
import { UserAssessment } from '../types/fitness';

interface InitialAssessmentModalProps {
  initialValue: UserAssessment;
  onComplete: (assessment: UserAssessment) => void;
  onCancel?: () => void;
  onLoadDemoProfile?: () => void;
}

const ALL_GOALS = [
  'Aumentar masa muscular',
  'Hipertrofia',
  'Tonificar',
  'Perder grasa corporal',
  'Reducir cintura',
  'Desarrollar fuerza',
  'Mejorar resistencia',
  'Mejorar condición física general',
  'Ganar volumen muscular',
  'Mejorar composición corporal',
  'Recuperar condición física después de un período de inactividad',
];

const EQUIPMENT_OPTIONS = [
  'Gimnasio completo',
  'Gimnasio básico',
  'Entrenamiento en casa',
  'Mancuernas',
  'Barras y discos',
  'Máquinas',
  'Bandas elásticas',
  'Peso corporal',
];

const WEEKDAYS_LIST = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export const InitialAssessmentModal: React.FC<InitialAssessmentModalProps> = ({
  initialValue,
  onComplete,
  onCancel,
  onLoadDemoProfile,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [form, setForm] = useState<UserAssessment>(initialValue);
  const [validationError, setValidationError] = useState<string | null>(null);

  const toggleGoal = (goal: string) => {
    setForm((prev) => {
      const exists = prev.selectedGoals.includes(goal);
      const nextGoals = exists
        ? prev.selectedGoals.filter((g) => g !== goal)
        : [...prev.selectedGoals, goal];
      const nextPrimary = nextGoals.includes(prev.primaryGoal)
        ? prev.primaryGoal
        : nextGoals[0] || goal;
      return {
        ...prev,
        selectedGoals: nextGoals.length > 0 ? nextGoals : [goal],
        primaryGoal: nextPrimary,
      };
    });
  };

  const toggleRestDay = (day: string) => {
    setForm((prev) => {
      const exists = prev.restDays.includes(day);
      return {
        ...prev,
        restDays: exists ? prev.restDays.filter((d) => d !== day) : [...prev.restDays, day],
      };
    });
  };

  const toggleEquipment = (eq: string) => {
    setForm((prev) => {
      const exists = prev.availableEquipment.includes(eq);
      const nextEq = exists
        ? prev.availableEquipment.filter((e) => e !== eq)
        : [...prev.availableEquipment, eq];
      return {
        ...prev,
        availableEquipment: nextEq.length > 0 ? nextEq : [eq],
      };
    });
  };

  const validateCurrentStep = (): boolean => {
    setValidationError(null);
    if (step === 1) {
      if (!form.name.trim()) {
        setValidationError('Por favor ingresa tu nombre para personalizar tu perfil.');
        return false;
      }
      if (form.age < 12 || form.age > 105) {
        setValidationError('Ingresa una edad válida entre 12 y 105 años.');
        return false;
      }
      if (form.heightCm < 110 || form.heightCm > 240) {
        setValidationError('Ingresa una altura válida en centímetros (110 - 240 cm).');
        return false;
      }
      if (form.currentWeightKg < 30 || form.currentWeightKg > 280) {
        setValidationError('Ingresa un peso actual válido en kilogramos (30 - 280 kg).');
        return false;
      }
    }
    if (step === 2) {
      if (form.selectedGoals.length === 0 || !form.primaryGoal) {
        setValidationError('Selecciona al menos un objetivo y define tu objetivo principal.');
        return false;
      }
    }
    if (step === 3) {
      if (form.daysPerWeek < 1 || form.daysPerWeek > 6) {
        setValidationError('Selecciona entre 1 y 6 días de entrenamiento por semana.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    if (step < 5) {
      setStep((s) => (s + 1) as 1 | 2 | 3 | 4 | 5);
    } else {
      onComplete({
        ...form,
        completedAt: new Date().toISOString().slice(0, 10),
      });
    }
  };

  const hasSafetyRedFlag =
    form.safetyQuestions.hasCardiovascularCondition ||
    form.safetyQuestions.hasAcuteJointPain ||
    form.safetyQuestions.hasRecentSurgery;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="assessment-wizard-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-3xl bg-[#12151E] border border-white/10 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[92vh]">
        {/* Wizard Header */}
        <div className="px-6 py-5 bg-[#0D1017] border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#CCFF00]">
              EVALUACIÓN INICIAL OBLIGATORIA · PASO {step} DE 5
            </p>
            <h2
              id="assessment-wizard-title"
              className="text-xl sm:text-2xl font-bold font-display text-[#F4F6F8] mt-0.5"
            >
              {step === 1 && '01. Datos Personales, Físicos y Medidas Iniciales'}
              {step === 2 && '02. Objetivos Principales y Prioridad'}
              {step === 3 && '03. Disponibilidad Semanal y Descanso'}
              {step === 4 && '04. Equipamiento de Entrenamiento'}
              {step === 5 && '05. Condiciones, Limitaciones y Seguridad Clínica'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {onLoadDemoProfile && (
              <button
                type="button"
                onClick={onLoadDemoProfile}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#CCFF00] transition-colors whitespace-nowrap"
              >
                Usar Perfil Demo Completo
              </button>
            )}
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-[#94A3B8] transition-colors"
              >
                Cerrar
              </button>
            )}
          </div>
        </div>

        {/* Step Progress Bar */}
        <div className="grid grid-cols-5 gap-1 px-6 pt-3 bg-[#12151E]">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[#CCFF00]' : 'bg-white/10'
              }`}
            />
          ))}
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {validationError && (
            <div className="p-3.5 rounded-xl bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#F4F6F8] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Nombre del Atleta</span>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8] focus:outline-none focus:border-[#CCFF00]"
                    placeholder="Ej. Carlos Mendoza"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Edad (años)</span>
                  <input
                    type="number"
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8] focus:outline-none focus:border-[#CCFF00]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Sexo (Opcional)</span>
                  <select
                    value={form.sex}
                    onChange={(e) => setForm({ ...form, sex: e.target.value })}
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8] focus:outline-none focus:border-[#CCFF00]"
                  >
                    <option value="Masculino">Masculino</option>
                    <option value="Femenino">Femenino</option>
                    <option value="Prefiero no indicar">Prefiero no indicar</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Altura (cm)</span>
                  <input
                    type="number"
                    value={form.heightCm}
                    onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })}
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Peso Actual (kg)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={form.currentWeightKg}
                    onChange={(e) =>
                      setForm({ ...form, currentWeightKg: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Peso Objetivo (kg, opcional)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    value={form.targetWeightKg}
                    onChange={(e) =>
                      setForm({ ...form, targetWeightKg: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Experiencia Entrenando</span>
                  <select
                    value={form.experienceLevel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        experienceLevel: e.target.value as UserAssessment['experienceLevel'],
                      })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  >
                    <option value="principiante">Principiante (&lt; 6 meses)</option>
                    <option value="intermedio">Intermedio (6 meses - 2 años)</option>
                    <option value="avanzado">Avanzado (&gt; 2 años)</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Meses sin entrenar (Inactividad)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={form.monthsWithoutTraining}
                    onChange={(e) =>
                      setForm({ ...form, monthsWithoutTraining: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Nivel Físico Actual</span>
                  <select
                    value={form.currentFitnessLevel}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        currentFitnessLevel: e.target.value as UserAssessment['currentFitnessLevel'],
                      })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  >
                    <option value="bajo">Bajo / Sedentario</option>
                    <option value="moderado">Moderado / Activo</option>
                    <option value="alto">Alto / Buena resistencia</option>
                    <option value="atletico">Atlético / Competitivo</option>
                  </select>
                </label>
              </div>

              <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                <p className="text-xs font-semibold text-[#F4F6F8] mb-3">
                  Medidas Corporales Iniciales (cm · opcional si las conoces)
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(
                    [
                      ['chestCm', 'Pecho'],
                      ['waistCm', 'Cintura'],
                      ['shouldersCm', 'Hombros'],
                      ['bicepsCm', 'Bíceps'],
                      ['forearmsCm', 'Antebrazos'],
                      ['thighsCm', 'Muslos'],
                      ['calvesCm', 'Pantorrillas'],
                      ['glutesCm', 'Glúteos'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="block">
                      <span className="text-[11px] text-[#94A3B8]">{label} (cm)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={form.initialMeasurements[key]}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            initialMeasurements: {
                              ...form.initialMeasurements,
                              [key]: Number(e.target.value),
                            },
                          })
                        }
                        className="mt-1 w-full rounded-lg bg-[#12151E] border border-white/10 px-2.5 py-1.5 text-xs font-mono-num text-[#F4F6F8]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <p className="text-xs text-[#94A3B8] mb-3">
                  Selecciona uno o varios objetivos para tu programación:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_GOALS.map((goal) => {
                    const active = form.selectedGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleGoal(goal)}
                        className={`min-h-[44px] px-4 py-2.5 rounded-xl text-left text-xs font-medium flex items-center justify-between border transition-colors ${
                          active
                            ? 'bg-[#CCFF00]/15 border-[#CCFF00] text-[#F4F6F8]'
                            : 'bg-[#181C28] border-white/10 text-[#94A3B8] hover:text-[#F4F6F8]'
                        }`}
                      >
                        <span>{goal}</span>
                        {active && <Check className="w-4 h-4 text-[#CCFF00] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block p-4 rounded-2xl bg-[#181C28] border border-white/10">
                <span className="text-xs font-semibold text-[#CCFF00]">
                  Establecer Objetivo Principal Prioritario
                </span>
                <select
                  value={form.primaryGoal}
                  onChange={(e) => setForm({ ...form, primaryGoal: e.target.value })}
                  className="mt-2 w-full rounded-xl bg-[#12151E] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                >
                  {form.selectedGoals.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Días disponibles por semana
                  </span>
                  <select
                    value={form.daysPerWeek}
                    onChange={(e) => setForm({ ...form, daysPerWeek: Number(e.target.value) })}
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8]"
                  >
                    {[2, 3, 4, 5, 6].map((d) => (
                      <option key={d} value={d}>
                        {d} días por semana
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Tiempo por entrenamiento
                  </span>
                  <select
                    value={form.minutesPerSession}
                    onChange={(e) =>
                      setForm({ ...form, minutesPerSession: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm font-mono-num text-[#F4F6F8]"
                  >
                    <option value={35}>35 minutos (Express)</option>
                    <option value={45}>45 minutos</option>
                    <option value={60}>60 minutos (Óptimo)</option>
                    <option value={75}>75 minutos</option>
                    <option value={90}>90 minutos (Avanzado)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">Horario preferido</span>
                  <select
                    value={form.preferredSchedule}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        preferredSchedule: e.target.value as UserAssessment['preferredSchedule'],
                      })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  >
                    <option value="mañana">Mañana (06:00 - 12:00)</option>
                    <option value="tarde">Tarde (12:00 - 19:00)</option>
                    <option value="noche">Noche (19:00 - 23:00)</option>
                  </select>
                </label>
              </div>

              <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10">
                <p className="text-xs font-semibold text-[#F4F6F8] mb-2">
                  Días de Descanso Fijos Preferidos
                </p>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS_LIST.map((day) => {
                    const isRest = form.restDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleRestDay(day)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                          isRest
                            ? 'bg-[#CCFF00] text-[#090A0F] border-[#CCFF00] font-semibold'
                            : 'bg-[#12151E] text-[#94A3B8] border-white/10 hover:text-[#F4F6F8]'
                        }`}
                      >
                        {day} {isRest ? '(Descanso)' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <label className="block">
                <span className="text-xs font-medium text-[#94A3B8]">
                  Entorno Principal de Entrenamiento
                </span>
                <select
                  value={form.equipmentCategory}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      equipmentCategory: e.target.value as UserAssessment['equipmentCategory'],
                    })
                  }
                  className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                >
                  <option value="Gimnasio completo">Gimnasio completo</option>
                  <option value="Gimnasio básico">Gimnasio básico</option>
                  <option value="Entrenamiento en casa">Entrenamiento en casa</option>
                  <option value="Peso corporal">Peso corporal (Calistenia)</option>
                </select>
              </label>

              <div>
                <p className="text-xs text-[#94A3B8] mb-2.5">
                  Marca todo el equipamiento al que tienes acceso:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {EQUIPMENT_OPTIONS.map((eq) => {
                    const active = form.availableEquipment.includes(eq);
                    return (
                      <button
                        key={eq}
                        type="button"
                        onClick={() => toggleEquipment(eq)}
                        className={`min-h-[44px] px-3 py-2.5 rounded-xl text-xs font-medium border flex items-center justify-between transition-colors ${
                          active
                            ? 'bg-[#CCFF00]/15 border-[#CCFF00] text-[#F4F6F8]'
                            : 'bg-[#181C28] border-white/10 text-[#94A3B8]'
                        }`}
                      >
                        <span>{eq}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#CCFF00]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Lesiones o molestias físicas (hombro, lumbar, rodilla, etc.)
                  </span>
                  <input
                    type="text"
                    value={form.physicalDiscomforts}
                    onChange={(e) => setForm({ ...form, physicalDiscomforts: e.target.value })}
                    placeholder="Ej. Molestia leve en hombro o ninguna"
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Limitaciones de movimiento
                  </span>
                  <input
                    type="text"
                    value={form.movementLimitations}
                    onChange={(e) => setForm({ ...form, movementLimitations: e.target.value })}
                    placeholder="Ej. Poca dorsiflexión de tobillo o ninguna"
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Ejercicios que NO puedes o deseas realizar
                  </span>
                  <input
                    type="text"
                    value={form.excludedExercisesText}
                    onChange={(e) => setForm({ ...form, excludedExercisesText: e.target.value })}
                    placeholder="Ej. Peso muerto convencional"
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#94A3B8]">
                    Preferencias personales de entrenamiento
                  </span>
                  <input
                    type="text"
                    value={form.personalPreferences}
                    onChange={(e) => setForm({ ...form, personalPreferences: e.target.value })}
                    placeholder="Ej. Priorizar mancuernas y control técnico"
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-sm text-[#F4F6F8]"
                  />
                </label>
              </div>

              {/* Clinical Safety Questions */}
              <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10 space-y-2.5">
                <p className="text-xs font-semibold text-[#F4F6F8]">
                  Cuestionario de Seguridad Deportiva (PAR-Q)
                </p>
                <label className="flex items-center gap-3 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.safetyQuestions.hasCardiovascularCondition}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        safetyQuestions: {
                          ...form.safetyQuestions,
                          hasCardiovascularCondition: e.target.checked,
                        },
                      })
                    }
                    className="rounded accent-[#CCFF00]"
                  />
                  <span>
                    ¿Presentas alguna condición cardiovascular, hipertensión no controlada o mareos al esfuerzo?
                  </span>
                </label>

                <label className="flex items-center gap-3 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.safetyQuestions.hasAcuteJointPain}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        safetyQuestions: {
                          ...form.safetyQuestions,
                          hasAcuteJointPain: e.target.checked,
                        },
                      })
                    }
                    className="rounded accent-[#CCFF00]"
                  />
                  <span>
                    ¿Sufres dolor articular o vertebral agudo que empeora con el movimiento?
                  </span>
                </label>

                <label className="flex items-center gap-3 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.safetyQuestions.hasRecentSurgery}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        safetyQuestions: {
                          ...form.safetyQuestions,
                          hasRecentSurgery: e.target.checked,
                        },
                      })
                    }
                    className="rounded accent-[#CCFF00]"
                  />
                  <span>¿Has tenido una intervención quirúrgica en los últimos 3 meses?</span>
                </label>
              </div>

              {hasSafetyRedFlag && (
                <div className="p-4 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                  <div className="text-xs text-[#F4F6F8] leading-relaxed">
                    <strong className="text-[#F59E0B]">
                      Recomendación de Evaluación Profesional:
                    </strong>{' '}
                    Has indicado una condición de seguridad relevante. KINETIX AI adaptará las cargas y excluirá ejercicios de riesgo articular, pero recomendamos contar con valoración médica o fisioterapéutica antes de realizar esfuerzos intensos.
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="px-6 py-4 bg-[#0D1017] border-t border-white/10 flex items-center justify-between gap-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4 | 5)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#F4F6F8] flex items-center gap-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Anterior
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleNext}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {step < 5 ? (
              <>
                Siguiente Paso
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Procesar Evaluación y Generar Plan IA
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
