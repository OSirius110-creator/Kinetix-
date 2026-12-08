import React, { useState } from 'react';
import {
  AlertTriangle,
  Apple,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { UserAssessment } from '../types/fitness';
import {
  DailyActivityLevel,
  DietPattern,
  NutritionAssessment,
} from '../types/nutrition';
import {
  COMMON_ALLERGENS_LIST,
  NUTRITIONAL_GOALS_LIST,
  SUPPORTED_REGIONS,
} from '../data/nutritionDatabase';

interface NutritionAssessmentModalProps {
  userAssessment: UserAssessment;
  initialNutritionAssessment: NutritionAssessment;
  onSaveAndGeneratePlan: (updated: NutritionAssessment) => void;
  onClose: () => void;
}

export const NutritionAssessmentModal: React.FC<NutritionAssessmentModalProps> = ({
  userAssessment,
  initialNutritionAssessment,
  onSaveAndGeneratePlan,
  onClose,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draft, setDraft] = useState<NutritionAssessment>(initialNutritionAssessment);
  const [favoriteInput, setFavoriteInput] = useState(
    initialNutritionAssessment.favoriteFoods.join(', ')
  );
  const [dislikedInput, setDislikedInput] = useState(
    initialNutritionAssessment.dislikedFoods.join(', ')
  );

  const toggleGoal = (goal: string) => {
    const exists = draft.nutritionalGoals.includes(goal);
    const nextGoals = exists
      ? draft.nutritionalGoals.filter((g) => g !== goal)
      : [...draft.nutritionalGoals, goal];
    const safeGoals = nextGoals.length > 0 ? nextGoals : [goal];
    setDraft({
      ...draft,
      nutritionalGoals: safeGoals,
      primaryNutritionalGoal: safeGoals.includes(draft.primaryNutritionalGoal)
        ? draft.primaryNutritionalGoal
        : safeGoals[0],
    });
  };

  const toggleAllergen = (allergenId: string) => {
    const exists = draft.allergiesAndIntolerances.includes(allergenId);
    const next = exists
      ? draft.allergiesAndIntolerances.filter((a) => a !== allergenId)
      : [...draft.allergiesAndIntolerances, allergenId];
    setDraft({
      ...draft,
      allergiesAndIntolerances: next,
    });
  };

  const hasSafetyFlag =
    draft.safetyScreening.hasMedicalConditionAffectingDiet ||
    draft.safetyScreening.hasClinicalPrescribedRestriction ||
    draft.safetyScreening.hasEatingDisorderHistory ||
    draft.safetyScreening.isPregnantOrLactating;

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const favoriteFoods = favoriteInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const dislikedFoods = dislikedInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onSaveAndGeneratePlan({
      ...draft,
      favoriteFoods,
      dislikedFoods,
      completedAt: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nutrition-assessment-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-3xl bg-[#12151E] border border-[#CCFF00]/40 shadow-2xl overflow-hidden my-auto flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0D1017] border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#CCFF00] text-[#090A0F] flex items-center justify-center">
              <Apple className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#CCFF00]">
                EVALUACIÓN NUTRICIONAL INICIAL · PASO {step} DE 3
              </p>
              <h2
                id="nutrition-assessment-title"
                className="text-lg sm:text-xl font-bold font-display text-[#F4F6F8]"
              >
                Configuración de Nutrición Inteligente IA
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar evaluación nutricional"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-[#F4F6F8]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="px-6 py-2.5 bg-[#181C28] border-b border-white/10 flex items-center gap-2">
          {[
            { num: 1 as const, label: '1. Actividad, Horarios y Objetivos' },
            { num: 2 as const, label: '2. Preferencias, Alergias y Región' },
            { num: 3 as const, label: '3. Seguridad y Generación IA' },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold transition-colors ${
                step === s.num
                  ? 'bg-[#CCFF00] text-[#090A0F]'
                  : 'bg-[#12151E] text-[#94A3B8] hover:text-[#F4F6F8]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleFinish} className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Pre-synced Profile Data Banner (Section 2 requirement: reuse existing profile data) */}
          <div className="p-4 rounded-2xl bg-[#181C28] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#CCFF00]">
                DATOS SINCRONIZADOS AUTOMÁTICAMENTE DESDE TU PERFIL Y ENTRENADOR IA
              </span>
              <span className="text-[11px] text-[#10B981] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Conectado
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-[#F4F6F8]">
              <div className="p-2 rounded-xl bg-[#12151E]">
                <span className="text-[#94A3B8] block text-[11px]">Edad / Sexo</span>
                <strong>
                  {userAssessment.age} años · {userAssessment.sex}
                </strong>
              </div>
              <div className="p-2 rounded-xl bg-[#12151E]">
                <span className="text-[#94A3B8] block text-[11px]">Peso / Altura</span>
                <strong>
                  {userAssessment.currentWeightKg} kg · {userAssessment.heightCm} cm
                </strong>
              </div>
              <div className="p-2 rounded-xl bg-[#12151E]">
                <span className="text-[#94A3B8] block text-[11px]">Entrenamiento</span>
                <strong>
                  {userAssessment.daysPerWeek} días/sem · {userAssessment.minutesPerSession}m ({userAssessment.preferredSchedule})
                </strong>
              </div>
              <div className="p-2 rounded-xl bg-[#12151E]">
                <span className="text-[#94A3B8] block text-[11px]">Objetivo Físico</span>
                <strong>{userAssessment.primaryGoal}</strong>
              </div>
            </div>
          </div>

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Nivel de Actividad Diaria (fuera del gimnasio)
                  </span>
                  <select
                    value={draft.dailyActivityLevel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        dailyActivityLevel: e.target.value as DailyActivityLevel,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  >
                    <option value="sedentario">Sedentario (trabajo de oficina / poco movimiento)</option>
                    <option value="ligero">Ligero (caminatas ocasionales, 5.000-7.000 pasos)</option>
                    <option value="moderado">Moderado (activo durante el día, 7.000-10.000 pasos)</option>
                    <option value="activo">Activo (trabajo dinámico o &gt;10.000 pasos diarios)</option>
                    <option value="muy_activo">Muy activo (trabajo físico intenso + entrenamiento)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Número de Comidas Preferidas al Día
                  </span>
                  <select
                    value={draft.preferredMealsCount}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        preferredMealsCount: Number(e.target.value) as 3 | 4 | 5 | 6,
                      })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  >
                    <option value={3}>3 comidas (Desayuno, Almuerzo, Cena)</option>
                    <option value={4}>4 comidas (+ Merienda pre/post entreno)</option>
                    <option value={5}>5 comidas (Desayuno, Media mañana, Almuerzo, Merienda, Cena)</option>
                    <option value={6}>6 comidas (+ Colación nocturna)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">Horario Desayuno</span>
                  <input
                    type="time"
                    value={draft.mealSchedule.breakfastTime}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mealSchedule: { ...draft.mealSchedule, breakfastTime: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-xl bg-[#181C28] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#CCFF00]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">Horario Almuerzo</span>
                  <input
                    type="time"
                    value={draft.mealSchedule.lunchTime}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mealSchedule: { ...draft.mealSchedule, lunchTime: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-xl bg-[#181C28] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#CCFF00]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">Horario Cena</span>
                  <input
                    type="time"
                    value={draft.mealSchedule.dinnerTime}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        mealSchedule: { ...draft.mealSchedule, dinnerTime: e.target.value },
                      })
                    }
                    className="mt-1 w-full rounded-xl bg-[#181C28] border border-white/10 px-3 py-2 text-xs font-mono-num text-[#CCFF00]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[#F4F6F8]">
                  Hábitos Alimenticios Actuales
                </span>
                <input
                  type="text"
                  value={draft.dietaryHabits}
                  onChange={(e) => setDraft({ ...draft, dietaryHabits: e.target.value })}
                  placeholder="Ej. Cocino en casa, como fuera al mediodía, suelo desayunar rápido..."
                  className="mt-1 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                />
              </label>

              <div>
                <span className="text-xs font-semibold text-[#F4F6F8] block mb-2">
                  Objetivos Nutricionales (Selecciona varios y define el principal)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {NUTRITIONAL_GOALS_LIST.map((goal) => {
                    const selected = draft.nutritionalGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => toggleGoal(goal)}
                        className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                          selected
                            ? 'bg-[#CCFF00]/15 border-[#CCFF00] text-[#F4F6F8] font-semibold'
                            : 'bg-[#181C28] border-white/10 text-[#94A3B8]'
                        }`}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[#CCFF00]">
                  Objetivo Nutricional Principal
                </span>
                <select
                  value={draft.primaryNutritionalGoal}
                  onChange={(e) =>
                    setDraft({ ...draft, primaryNutritionalGoal: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-[#CCFF00]/40 px-3.5 py-2.5 text-xs font-semibold text-[#F4F6F8]"
                >
                  {draft.nutritionalGoals.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Preferencia / Patrón Alimenticio
                  </span>
                  <select
                    value={draft.dietPattern}
                    onChange={(e) =>
                      setDraft({ ...draft, dietPattern: e.target.value as DietPattern })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  >
                    <option value="Omnívora equilibrada">Omnívora equilibrada</option>
                    <option value="Vegetariana">Vegetariana (ovo-láctea)</option>
                    <option value="Vegana">Vegana (100% vegetal)</option>
                    <option value="Sin lactosa">Sin lactosa</option>
                    <option value="Sin gluten">Sin gluten</option>
                    <option value="Mediterránea / Regional">Mediterránea / Regional</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Presupuesto para Alimentación
                  </span>
                  <select
                    value={draft.budgetLevel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        budgetLevel: e.target.value as 'económico' | 'moderado' | 'amplio',
                      })
                    }
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  >
                    <option value="económico">Económico (ingredientes básicos accesibles)</option>
                    <option value="moderado">Moderado (equilibrio costo-variedad)</option>
                    <option value="amplio">Amplio (incluye pescados azules, frutos secos premium)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    País o Región donde compras alimentos
                  </span>
                  <select
                    value={draft.countryOrRegion}
                    onChange={(e) => setDraft({ ...draft, countryOrRegion: e.target.value })}
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  >
                    {SUPPORTED_REGIONS.map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <span className="text-xs font-semibold text-[#F4F6F8] block mb-2">
                  Intolerancias y Alergias (Se excluirán automáticamente del plan y sustituciones)
                </span>
                <div className="flex flex-wrap gap-2">
                  {COMMON_ALLERGENS_LIST.map((item) => {
                    const active = draft.allergiesAndIntolerances.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleAllergen(item.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#F4F6F8] font-bold'
                            : 'bg-[#181C28] border-white/10 text-[#94A3B8]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Alimentos Favoritos (separados por coma)
                  </span>
                  <input
                    type="text"
                    value={favoriteInput}
                    onChange={(e) => setFavoriteInput(e.target.value)}
                    placeholder="Pollo, huevos, avena, arroz, plátano, aguacate..."
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-[#F4F6F8]">
                    Alimentos que NO consumes (separados por coma)
                  </span>
                  <input
                    type="text"
                    value={dislikedInput}
                    onChange={(e) => setDislikedInput(e.target.value)}
                    placeholder="Ej. Brócoli, atún, lentejas..."
                    className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-[#F4F6F8]">
                  Otras Restricciones Alimentarias o Preferencias Culturales
                </span>
                <input
                  type="text"
                  value={draft.dietaryRestrictions}
                  onChange={(e) =>
                    setDraft({ ...draft, dietaryRestrictions: e.target.value })
                  }
                  placeholder="Ej. Bajo en sodio, comidas rápidas de preparar..."
                  className="mt-1.5 w-full rounded-xl bg-[#181C28] border border-white/10 px-3.5 py-2.5 text-xs text-[#F4F6F8]"
                />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-[#181C28] border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#CCFF00]">
                  <ShieldAlert className="w-4 h-4" />
                  <span>PREGUNTAS DE SEGURIDAD Y RESPONSABILIDAD NUTRICIONAL</span>
                </div>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  La IA actúa como herramienta de orientación nutricional deportiva y no sustituye a un nutricionista colegiado ni a un médico. Marca si existe alguna situación que requiera atención especializada:
                </p>

                <div className="space-y-2.5 pt-1">
                  <label className="flex items-center gap-2.5 text-xs text-[#F4F6F8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.safetyScreening.hasMedicalConditionAffectingDiet}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          safetyScreening: {
                            ...draft.safetyScreening,
                            hasMedicalConditionAffectingDiet: e.target.checked,
                          },
                        })
                      }
                      className="rounded accent-[#CCFF00]"
                    />
                    <span>
                      Tengo una condición médica metabólica, renal, digestiva o endocrina (ej. diabetes, patología renal)
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs text-[#F4F6F8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.safetyScreening.hasClinicalPrescribedRestriction}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          safetyScreening: {
                            ...draft.safetyScreening,
                            hasClinicalPrescribedRestriction: e.target.checked,
                          },
                        })
                      }
                      className="rounded accent-[#CCFF00]"
                    />
                    <span>
                      Cuento con una pauta dietética clínica prescrita actualmente por un profesional sanitario
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs text-[#F4F6F8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.safetyScreening.hasEatingDisorderHistory}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          safetyScreening: {
                            ...draft.safetyScreening,
                            hasEatingDisorderHistory: e.target.checked,
                          },
                        })
                      }
                      className="rounded accent-[#CCFF00]"
                    />
                    <span>
                      Tengo antecedentes o tratamiento activo relacionado con trastornos de la conducta alimentaria (TCA)
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 text-xs text-[#F4F6F8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.safetyScreening.isPregnantOrLactating}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          safetyScreening: {
                            ...draft.safetyScreening,
                            isPregnantOrLactating: e.target.checked,
                          },
                        })
                      }
                      className="rounded accent-[#CCFF00]"
                    />
                    <span>Me encuentro en período de embarazo o lactancia</span>
                  </label>
                </div>

                {hasSafetyFlag && (
                  <div className="p-4 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/50 text-xs text-[#F4F6F8] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-[#F59E0B] block">
                        Medida de Seguridad Activada
                      </strong>
                      KINETIX AI no generará dietas terapéuticas, ayunos ni déficits restrictivos. Se mostrará orientación educativa equilibrada de mantenimiento y te recomendamos supervisión directa con un nutricionista o médico especialista.
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer Navigation Buttons */}
          <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <div>
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((step - 1) as 1 | 2)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#F4F6F8]"
                >
                  Paso Anterior
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => setStep((step + 1) as 2 | 3)}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs"
                >
                  Siguiente Paso
                </button>
              ) : (
                <button
                  type="submit"
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#CCFF00] hover:bg-[#b8e600] text-[#090A0F] font-bold text-xs flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  Calcular Necesidades y Generar Plan Alimenticio IA
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
