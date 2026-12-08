import React from 'react';
import { ExerciseDefinition } from '../types/fitness';
import { AnatomyZoneId } from '../data/exerciseMediaCatalog';
import { getExerciseMuscleMap } from '../utils/exerciseMedia';

interface AnatomicalMuscleDiagramProps {
  exercise: ExerciseDefinition;
}

/**
 * Precision dark-mode human anatomical visualization (Anterior + Posterior views).
 * Strictly highlights only the targeted primary (#CCFF00) and secondary (#10B981)
 * muscle zones linked to the active exercise — zero generic or invented highlights.
 */
export const AnatomicalMuscleDiagram: React.FC<AnatomicalMuscleDiagramProps> = ({
  exercise,
}) => {
  const {
    primaryZones,
    secondaryZones,
    preferredView,
    primaryLabels,
    secondaryLabels,
  } = getExerciseMuscleMap(exercise);

  const primarySet = new Set<AnatomyZoneId>(primaryZones);
  const secondarySet = new Set<AnatomyZoneId>(secondaryZones);

  const getZoneStyle = (zone: AnatomyZoneId) => {
    if (primarySet.has(zone)) {
      return {
        fill: '#CCFF00',
        fillOpacity: 0.88,
        stroke: '#E6FF66',
        strokeWidth: 1.2,
      };
    }
    if (secondarySet.has(zone)) {
      return {
        fill: '#10B981',
        fillOpacity: 0.58,
        stroke: '#34D399',
        strokeWidth: 0.9,
      };
    }
    return {
      fill: '#232838',
      fillOpacity: 0.72,
      stroke: '#333A4F',
      strokeWidth: 0.65,
    };
  };

  const frontActive =
    preferredView === 'front' ||
    preferredView === 'both' ||
    primaryZones.some((z) =>
      [
        'pectoral_clavicular',
        'pectoral_esternal',
        'serrato',
        'deltoide_anterior',
        'deltoide_lateral',
        'biceps',
        'braquial_antebrazo',
        'recto_abdominal',
        'oblicuos',
        'cuadriceps',
        'aductores',
        'flexores_cadera',
      ].includes(z)
    );

  const backActive =
    preferredView === 'back' ||
    preferredView === 'both' ||
    primaryZones.some((z) =>
      [
        'deltoide_posterior',
        'triceps',
        'dorsal_ancho',
        'trapecio_romboides',
        'erector_espinal',
        'isquiosurales',
        'gluteo_mayor',
        'gluteo_medio',
        'gemelos',
      ].includes(z)
    );

  return (
    <div
      data-testid="anatomical-muscle-diagram"
      data-exercise-id={exercise.id}
      className="w-full h-full bg-[#090A0F] flex flex-col justify-between px-3.5 pb-3.5 pt-2 sm:px-5 sm:pb-4 sm:pt-1 select-none"
    >
      {/* Dual Anterior & Posterior Figures */}
      <div className="flex-1 min-h-0 flex items-center justify-center gap-5 sm:gap-10 py-1">
        {/* ANTERIOR (FRONT) VIEW */}
        <div
          className={`flex flex-col items-center h-[190px] sm:h-[275px] transition-opacity ${
            frontActive ? 'opacity-100' : 'opacity-55'
          }`}
        >
          <svg
            viewBox="0 0 180 340"
            className="h-full w-auto drop-shadow-[0_0_24px_rgba(0,0,0,0.65)]"
            role="img"
            aria-label={`Vista anatómica anterior para ${exercise.name}`}
          >
            <defs>
              <radialGradient id={`glow-front-${exercise.id}`} cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="rgba(204,255,0,0.12)" />
                <stop offset="100%" stopColor="rgba(9,10,15,0)" />
              </radialGradient>
            </defs>

            <rect x="0" y="0" width="180" height="340" fill={`url(#glow-front-${exercise.id})`} />

            {/* Subtle Body Silhouette Outline (Head, Neck, Hands, Calves/Feet) */}
            <g fill="#161A25" stroke="#2D3448" strokeWidth="1">
              {/* Head & Neck */}
              <ellipse cx="90" cy="24" rx="14" ry="17" />
              <path d="M81 39 L99 39 L103 52 L77 52 Z" />
              {/* Lower arms / hands */}
              <path d="M35 122 L27 166 L34 176 L41 165 L46 124 Z" />
              <path d="M145 122 L153 166 L146 176 L139 165 L134 124 Z" />
              {/* Calves / Shins / Feet */}
              <path d="M62 248 L79 248 L76 312 L64 312 Z" />
              <path d="M101 248 L118 248 L116 312 L104 312 Z" />
              <ellipse cx="69" cy="322" rx="9" ry="5" />
              <ellipse cx="111" cy="322" rx="9" ry="5" />
            </g>

            {/* Trapezius upper contour */}
            <path
              d="M77 48 L56 58 L65 62 L81 54 Z M103 48 L124 58 L115 62 L99 54 Z"
              {...getZoneStyle('trapecio_romboides')}
            />

            {/* Pectoral Mayor - Porción Clavicular (Superior) */}
            <path
              d="M64 60 Q76 57 88 64 L88 73 Q74 72 60 69 Z"
              {...getZoneStyle('pectoral_clavicular')}
            />
            <path
              d="M116 60 Q104 57 92 64 L92 73 Q106 72 120 69 Z"
              {...getZoneStyle('pectoral_clavicular')}
            />

            {/* Pectoral Mayor - Porción Esternocostal (Media/Inferior) */}
            <path
              d="M60 71 Q74 74 88 75 L88 94 Q70 96 58 84 Z"
              {...getZoneStyle('pectoral_esternal')}
            />
            <path
              d="M120 71 Q106 74 92 75 L92 94 Q110 96 122 84 Z"
              {...getZoneStyle('pectoral_esternal')}
            />

            {/* Deltoides Anterior */}
            <path
              d="M52 59 Q44 65 46 79 L57 81 Q60 68 62 61 Z"
              {...getZoneStyle('deltoide_anterior')}
            />
            <path
              d="M128 59 Q136 65 134 79 L123 81 Q120 68 118 61 Z"
              {...getZoneStyle('deltoide_anterior')}
            />

            {/* Deltoides Lateral (Outer cap) */}
            <path
              d="M46 61 Q37 68 38 84 L46 83 Q46 70 51 62 Z"
              {...getZoneStyle('deltoide_lateral')}
            />
            <path
              d="M134 61 Q143 68 142 84 L134 83 Q134 70 129 62 Z"
              {...getZoneStyle('deltoide_lateral')}
            />

            {/* Bíceps Braquial */}
            <path
              d="M41 85 Q35 102 38 118 L48 118 Q52 102 51 85 Z"
              {...getZoneStyle('biceps')}
            />
            <path
              d="M139 85 Q145 102 142 118 L132 118 Q128 102 129 85 Z"
              {...getZoneStyle('biceps')}
            />

            {/* Braquial / Antebrazo */}
            <path
              d="M36 120 Q32 138 34 155 L42 155 Q46 138 47 120 Z"
              {...getZoneStyle('braquial_antebrazo')}
            />
            <path
              d="M144 120 Q148 138 146 155 L138 155 Q134 138 133 120 Z"
              {...getZoneStyle('braquial_antebrazo')}
            />

            {/* Serrato Anterior */}
            <path
              d="M57 90 L66 97 L65 116 L57 109 Z M123 90 L114 97 L115 116 L123 109 Z"
              {...getZoneStyle('serrato')}
            />

            {/* Recto Abdominal (6-pack segmented contour) */}
            <g {...getZoneStyle('recto_abdominal')}>
              <rect x="77" y="97" width="11" height="13" rx="3" />
              <rect x="92" y="97" width="11" height="13" rx="3" />
              <rect x="77" y="113" width="11" height="13" rx="3" />
              <rect x="92" y="113" width="11" height="13" rx="3" />
              <rect x="78" y="129" width="10" height="14" rx="3" />
              <rect x="92" y="129" width="10" height="14" rx="3" />
              <path d="M80 146 L100 146 L94 166 L86 166 Z" />
            </g>

            {/* Oblicuos Externos */}
            <path
              d="M61 102 L74 102 L75 152 L61 142 Z M119 102 L106 102 L105 152 L119 142 Z"
              {...getZoneStyle('oblicuos')}
            />

            {/* Flexores de Cadera */}
            <path
              d="M62 153 L78 164 L74 180 L59 170 Z M118 153 L102 164 L106 180 L121 170 Z"
              {...getZoneStyle('flexores_cadera')}
            />

            {/* Aductores */}
            <path
              d="M78 173 L88 175 L84 224 L74 218 Z M102 173 L92 175 L96 224 L106 218 Z"
              {...getZoneStyle('aductores')}
            />

            {/* Cuádriceps Femoral */}
            <path
              d="M57 174 Q51 208 59 244 L78 244 Q82 208 77 176 Z"
              {...getZoneStyle('cuadriceps')}
            />
            <path
              d="M123 174 Q129 208 121 244 L102 244 Q98 208 103 176 Z"
              {...getZoneStyle('cuadriceps')}
            />
          </svg>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mt-1">
            Anterior
          </span>
        </div>

        {/* POSTERIOR (BACK) VIEW */}
        <div
          className={`flex flex-col items-center h-[190px] sm:h-[275px] transition-opacity ${
            backActive ? 'opacity-100' : 'opacity-55'
          }`}
        >
          <svg
            viewBox="0 0 180 340"
            className="h-full w-auto drop-shadow-[0_0_24px_rgba(0,0,0,0.65)]"
            role="img"
            aria-label={`Vista anatómica posterior para ${exercise.name}`}
          >
            <defs>
              <radialGradient id={`glow-back-${exercise.id}`} cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="rgba(204,255,0,0.12)" />
                <stop offset="100%" stopColor="rgba(9,10,15,0)" />
              </radialGradient>
            </defs>

            <rect x="0" y="0" width="180" height="340" fill={`url(#glow-back-${exercise.id})`} />

            {/* Subtle Posterior Silhouette */}
            <g fill="#161A25" stroke="#2D3448" strokeWidth="1">
              <ellipse cx="90" cy="24" rx="14" ry="17" />
              <path d="M80 39 L100 39 L104 52 L76 52 Z" />
              <path d="M35 122 L27 166 L34 176 L41 165 L46 124 Z" />
              <path d="M145 122 L153 166 L146 176 L139 165 L134 124 Z" />
              {/* Calves */}
              <path d="M61 248 Q56 276 64 312 L76 312 Q81 276 78 248 Z" />
              <path d="M119 248 Q124 276 116 312 L104 312 Q99 276 102 248 Z" />
              <ellipse cx="69" cy="322" rx="9" ry="5" />
              <ellipse cx="111" cy="322" rx="9" ry="5" />
            </g>

            {/* Trapecio & Romboides */}
            <path
              d="M78 48 L102 48 L116 64 L90 108 L64 64 Z"
              {...getZoneStyle('trapecio_romboides')}
            />

            {/* Deltoides Posterior */}
            <path
              d="M48 61 Q44 74 49 84 L62 80 Q62 67 56 59 Z"
              {...getZoneStyle('deltoide_posterior')}
            />
            <path
              d="M132 61 Q136 74 131 84 L118 80 Q118 67 124 59 Z"
              {...getZoneStyle('deltoide_posterior')}
            />

            {/* Dorsal Ancho & Redondo Mayor */}
            <path
              d="M57 82 L84 106 L84 138 L64 130 Q54 106 57 82 Z"
              {...getZoneStyle('dorsal_ancho')}
            />
            <path
              d="M123 82 L96 106 L96 138 L116 130 Q126 106 123 82 Z"
              {...getZoneStyle('dorsal_ancho')}
            />

            {/* Erectores Espinales */}
            <path
              d="M82 110 L89 110 L88 156 L77 154 Z M98 110 L91 110 L92 156 L103 154 Z"
              {...getZoneStyle('erector_espinal')}
            />

            {/* Tríceps Braquial */}
            <path
              d="M41 85 Q35 102 38 118 L49 118 Q53 102 51 85 Z"
              {...getZoneStyle('triceps')}
            />
            <path
              d="M139 85 Q145 102 142 118 L131 118 Q127 102 129 85 Z"
              {...getZoneStyle('triceps')}
            />

            {/* Antebrazo Posterior */}
            <path
              d="M36 120 Q32 138 34 155 L43 155 Q46 138 47 120 Z"
              {...getZoneStyle('braquial_antebrazo')}
            />
            <path
              d="M144 120 Q148 138 146 155 L137 155 Q134 138 133 120 Z"
              {...getZoneStyle('braquial_antebrazo')}
            />

            {/* Glúteo Medio (Upper lateral glute) */}
            <path
              d="M60 151 Q71 149 82 156 L74 167 L58 164 Z"
              {...getZoneStyle('gluteo_medio')}
            />
            <path
              d="M120 151 Q109 149 98 156 L106 167 L122 164 Z"
              {...getZoneStyle('gluteo_medio')}
            />

            {/* Glúteo Mayor */}
            <path
              d="M58 164 Q74 162 88 168 L88 197 Q64 202 56 184 Z"
              {...getZoneStyle('gluteo_mayor')}
            />
            <path
              d="M122 164 Q106 162 92 168 L92 197 Q116 202 124 184 Z"
              {...getZoneStyle('gluteo_mayor')}
            />

            {/* Isquiosurales (Hamstrings) */}
            <path
              d="M58 197 Q72 202 84 201 L80 245 L61 245 Q55 220 58 197 Z"
              {...getZoneStyle('isquiosurales')}
            />
            <path
              d="M122 197 Q108 202 96 201 L100 245 L119 245 Q125 220 122 197 Z"
              {...getZoneStyle('isquiosurales')}
            />

            {/* Gemelos / Pantorrillas (Gastrocnemio y Sóleo) */}
            <path
              d="M61 250 Q56 270 63 295 L75 295 Q80 270 78 250 Z"
              {...getZoneStyle('gemelos')}
            />
            <path
              d="M119 250 Q124 270 117 295 L105 295 Q100 270 102 250 Z"
              {...getZoneStyle('gemelos')}
            />
          </svg>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mt-1">
            Posterior
          </span>
        </div>
      </div>

      {/* Clean Muscle Stimulus Legend Tied Directly to Active Exercise */}
      <div className="pt-2 border-t border-white/8 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-[#CCFF00] shrink-0" />
            <span>Principal: {primaryLabels.join(' · ')}</span>
          </span>
          {secondaryLabels.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0" />
              <span>Secundario: {secondaryLabels.slice(0, 2).join(' · ')}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
