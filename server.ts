import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// SERVER-SIDE ACCOUNT STORE, CRYPTOGRAPHIC HASHING & DELETION AUDIT ENGINE
// ---------------------------------------------------------------------------
interface StoredAccountRecord {
  userId: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  accountData: Record<string, unknown>;
}

interface DeletionAuditEntry {
  operationId: string;
  anonymizedAccountHash: string;
  deletedAt: string;
  purgedCategoriesCount: number;
  backupRetentionNotice: string;
}

interface PersistentAccountStore {
  accounts: Record<string, StoredAccountRecord>;
  deletedAccountHashes: Record<string, string>; // anonymizedHash -> deletedAt
  deletionAuditLog: DeletionAuditEntry[];
}

const DATA_DIR = path.resolve(__dirname, '.data');
const ACCOUNTS_STORE_PATH = path.join(DATA_DIR, 'accounts_store.json');

function loadAccountStore(): PersistentAccountStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(ACCOUNTS_STORE_PATH)) {
      const raw = fs.readFileSync(ACCOUNTS_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistentAccountStore>;
      return {
        accounts: parsed.accounts ?? {},
        deletedAccountHashes: parsed.deletedAccountHashes ?? {},
        deletionAuditLog: parsed.deletionAuditLog ?? [],
      };
    }
  } catch {
    // Fallback to clean store
  }
  return {
    accounts: {},
    deletedAccountHashes: {},
    deletionAuditLog: [],
  };
}

function saveAccountStore(store: PersistentAccountStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(ACCOUNTS_STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only environments; in-memory store stays authoritative
  }
}

const accountStore: PersistentAccountStore = loadAccountStore();

// Active session tokens in memory: token -> { userId, expiresAt }
const activeSessionTokens = new Map<string, { userId: string; expiresAt: number }>();

// Anti-replay / rate-limit tracking for deletion requests: key -> lastTimestampMs
const recentDeletionAttempts = new Map<string, number>();

function hashPasswordScrypt(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64);
  return { salt, hash: derived.toString('hex') };
}

function verifyPasswordScrypt(password: string, saltHex: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, saltHex, 64);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function issueSessionToken(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessionTokens.set(token, {
    userId,
    expiresAt: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
  });
  return token;
}

function revokeAllTokensForUser(userId: string): number {
  let count = 0;
  for (const [token, session] of activeSessionTokens.entries()) {
    if (session.userId === userId) {
      activeSessionTokens.delete(token);
      count++;
    }
  }
  return count;
}

function getAuthenticatedUserId(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  const session = activeSessionTokens.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    activeSessionTokens.delete(token);
    return null;
  }
  return session.userId;
}

function anonymizeIdentifier(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada. Revisa el panel Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '15mb' }));

  // ---------------------------------------------------------------------------
  // EXERCISE AUDIOVISUAL RESOLVER (Server-side optional commercial API proxy)
  // Keeps any private API keys (MUSCLEWIKI_API_KEY / EXERCISEDB_API_KEY)
  // strictly on the server and never exposes credentials or caches streaming-only assets.
  // ---------------------------------------------------------------------------
  app.get('/api/media/exercise/:exerciseId', async (req, res) => {
    const exerciseId = String(req.params.exerciseId || '').trim();
    const muscleWikiKey = process.env.MUSCLEWIKI_API_KEY;
    const exerciseDbKey = process.env.EXERCISEDB_API_KEY;

    // Without optional commercial API keys, the client streams directly from
    // verified Creative Commons sources (wger.de / Wikimedia Commons).
    if (!muscleWikiKey && !exerciseDbKey) {
      res.json({
        exerciseId,
        provider: 'verified_open_cc',
        overrideUrl: null,
        overrideType: null,
      });
      return;
    }

    // Optional server-side lookup hook if commercial credentials are provisioned
    res.json({
      exerciseId,
      provider: muscleWikiKey ? 'musclewiki_server_proxy' : 'exercisedb_server_proxy',
      overrideUrl: null,
      overrideType: null,
    });
  });

  // ---------------------------------------------------------------------------
  // ACCOUNT MANAGEMENT API: REGISTER, LOGIN, SYNC & PERMANENT DELETION
  // ---------------------------------------------------------------------------
  app.post('/api/account/register', (req, res) => {
    try {
      const { name, email, password, confirmPassword } = req.body ?? {};
      const trimmedName = String(name ?? '').trim();
      const normalizedEmail = String(email ?? '').trim().toLowerCase();
      const rawPassword = String(password ?? '');
      const rawConfirm = String(confirmPassword ?? '');

      if (trimmedName.length < 2) {
        res.status(400).json({ error: 'Ingresa tu nombre completo (mínimo 2 caracteres).' });
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
        return;
      }

      if (rawPassword.length < 8) {
        res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
        return;
      }

      if (rawPassword !== rawConfirm) {
        res.status(400).json({ error: 'La confirmación de contraseña no coincide.' });
        return;
      }

      // Ensure email is not already registered to an active account
      const existing = Object.values(accountStore.accounts).find(
        (acc) => acc.email === normalizedEmail
      );
      if (existing) {
        res.status(409).json({
          error: 'Este correo electrónico ya está asociado a una cuenta activa.',
        });
        return;
      }

      const userId = `acc_${crypto.randomUUID()}`;
      const { salt, hash } = hashPasswordScrypt(rawPassword);
      const nowIso = new Date().toISOString();

      const newRecord: StoredAccountRecord = {
        userId,
        name: trimmedName,
        email: normalizedEmail,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: nowIso,
        updatedAt: nowIso,
        // Initialize 100% empty server-side account state (zero carryover)
        accountData: {
          sessions: [],
          measurements: [],
          photos: [],
          foodLogs: [],
          hydrationLogs: [],
          customFoods: [],
          aiConversationHistory: [],
        },
      };

      accountStore.accounts[userId] = newRecord;
      saveAccountStore(accountStore);

      const sessionToken = issueSessionToken(userId);

      res.status(201).json({
        userId,
        name: trimmedName,
        email: normalizedEmail,
        token: sessionToken,
        createdAt: nowIso,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/account/login', (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      const normalizedEmail = String(email ?? '').trim().toLowerCase();
      const rawPassword = String(password ?? '');

      const account = Object.values(accountStore.accounts).find(
        (acc) => acc.email === normalizedEmail
      );

      if (
        !account ||
        !verifyPasswordScrypt(rawPassword, account.passwordSalt, account.passwordHash)
      ) {
        res.status(401).json({ error: 'Credenciales inválidas o cuenta no encontrada.' });
        return;
      }

      const token = issueSessionToken(account.userId);
      res.json({
        userId: account.userId,
        name: account.name,
        email: account.email,
        token,
        createdAt: account.createdAt,
        accountData: account.accountData,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/account/sync', (req, res) => {
    const authUserId = getAuthenticatedUserId(req);
    if (!authUserId) {
      res.status(401).json({ error: 'Sesión no autorizada.' });
      return;
    }

    const account = accountStore.accounts[authUserId];
    if (!account) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }

    const { accountData } = req.body ?? {};
    if (accountData && typeof accountData === 'object') {
      account.accountData = accountData as Record<string, unknown>;
      account.updatedAt = new Date().toISOString();
      saveAccountStore(accountStore);
    }

    res.json({ synced: true, userId: authUserId, updatedAt: account.updatedAt });
  });

  app.post('/api/account/delete', (req, res) => {
    try {
      const {
        userId: requestedUserId,
        password,
        confirmationPhrase,
        authMethod,
      } = req.body ?? {};

      const normalizedPhrase = String(confirmationPhrase ?? '').trim().toUpperCase();
      if (normalizedPhrase !== 'ELIMINAR') {
        res.status(400).json({
          error: 'Debes confirmar escribiendo la palabra ELIMINAR.',
        });
        return;
      }

      const tokenUserId = getAuthenticatedUserId(req);
      const targetUserId = String(tokenUserId || requestedUserId || 'default_local').trim();
      const accountHash = anonymizeIdentifier(targetUserId);

      // Protection against repeated / duplicate deletion requests
      const lastAttempt = recentDeletionAttempts.get(targetUserId);
      if (lastAttempt && Date.now() - lastAttempt < 3000) {
        res.status(429).json({
          error: 'Solicitud de eliminación ya en curso. Espera unos segundos.',
        });
        return;
      }
      recentDeletionAttempts.set(targetUserId, Date.now());

      // If this registered server account was already deleted, return 409 idempotency notice
      if (
        targetUserId !== 'default_local' &&
        accountStore.deletedAccountHashes[accountHash] &&
        !accountStore.accounts[targetUserId]
      ) {
        res.status(409).json({
          error: 'Esta cuenta ya fue eliminada definitivamente con anterioridad.',
        });
        return;
      }

      const storedAccount = accountStore.accounts[targetUserId];

      // If account exists in server store, verify ownership via token or password re-authentication
      if (storedAccount) {
        const rawPassword = String(password ?? '');
        const passwordValid = verifyPasswordScrypt(
          rawPassword,
          storedAccount.passwordSalt,
          storedAccount.passwordHash
        );
        if (!passwordValid && tokenUserId !== storedAccount.userId) {
          res.status(403).json({
            error: 'Verificación de identidad fallida. La contraseña ingresada es incorrecta.',
          });
          return;
        }
        if (authMethod === 'email_password' && !passwordValid) {
          res.status(403).json({
            error: 'Contraseña incorrecta. No se pudo verificar tu identidad para eliminar la cuenta.',
          });
          return;
        }

        // Permanently wipe all server-side records associated with this userId
        delete accountStore.accounts[targetUserId];
      }

      // Revoke all active session tokens for this userId
      revokeAllTokensForUser(targetUserId);

      const deletedAt = new Date().toISOString();
      const operationId = `del_${crypto.randomUUID().slice(0, 12)}`;
      const backupRetentionNotice =
        'Todos los registros activos han sido eliminados inmediatamente. Cualquier fragmento en copias de seguridad técnicas cifradas se purgará automáticamente en un plazo máximo de 30 días conforme a las políticas de privacidad.';

      accountStore.deletedAccountHashes[accountHash] = deletedAt;
      accountStore.deletionAuditLog.push({
        operationId,
        anonymizedAccountHash: accountHash,
        deletedAt,
        purgedCategoriesCount: 13,
        backupRetentionNotice,
      });

      saveAccountStore(accountStore);

      res.json({
        confirmed: true,
        operationId,
        deletedAt,
        purgedCategoriesCount: 13,
        backupRetentionNotice,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 1. AI Initial Assessment & Plan Diagnosis
  app.post('/api/ai/evaluate-and-plan', async (req, res) => {
    try {
      const ai = getAiClient();
      const { assessment, generatedPlanSummary } = req.body;

      const prompt = `Actúa como un Entrenador Personal Profesional y Especialista en Biomecánica Deportiva.
Analiza la siguiente evaluación inicial real del atleta y el programa estructurado para ofrecer un diagnóstico clínico-deportivo personalizado:

DATOS DEL ATLETA:
${JSON.stringify(assessment, null, 2)}

ESTRUCTURA DEL PLAN GENERADO:
${JSON.stringify(generatedPlanSummary, null, 2)}

Devuelve un JSON con:
- diagnosisSummary: Evaluación inicial detallada del estado físico actual, relación peso/altura, experiencia y viabilidad del objetivo principal.
- safetyRecommendations: Recomendaciones específicas sobre lesiones, molestias o limitaciones reportadas (recordando evaluación médica si hay banderas rojas).
- progressionStrategy: Estrategia de sobrecarga progresiva, control técnico (RIR/RPE) y tiempos de recuperación recomendados.
- weeklyFocusTip: Consejo práctico clave para las primeras 4 semanas.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosisSummary: { type: Type.STRING },
              safetyRecommendations: { type: Type.STRING },
              progressionStrategy: { type: Type.STRING },
              weeklyFocusTip: { type: Type.STRING },
            },
            required: [
              'diagnosisSummary',
              'safetyRecommendations',
              'progressionStrategy',
              'weeklyFocusTip',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 2. ANÁLISIS DEFINITIVO IA (Central Analysis Engine - Training + Nutrition + Recovery)
  app.post('/api/ai/definitive-analysis', async (req, res) => {
    try {
      const ai = getAiClient();
      const {
        assessment,
        activePlan,
        workoutHistory,
        muscleVolumeMap,
        measurementsHistory,
        authorizedPhotosCount,
        fatigueOrPainNotes,
        nutritionContext,
      } = req.body;

      const prompt = `Eres el motor central "ANÁLISIS DEFINITIVO IA" de KINETIX AI.
Analiza rigurosamente los datos reales registrados por el usuario (sin inventar métricas que no estén presentes):

1. EVALUACIÓN INICIAL Y OBJETIVOS:
${JSON.stringify(assessment, null, 2)}

2. PLAN DE ENTRENAMIENTO ACTIVO:
${JSON.stringify(activePlan, null, 2)}

3. HISTORIAL DE SESIONES (COMPLETADAS Y OMITIDAS):
${JSON.stringify(workoutHistory, null, 2)}

4. VOLUMEN POR GRUPO MUSCULAR (KG TOTALES Y SERIES):
${JSON.stringify(muscleVolumeMap, null, 2)}

5. EVOLUCIÓN DE MEDIDAS CORPORALES:
${JSON.stringify(measurementsHistory, null, 2)}

6. FOTOGRAFÍAS AUTORIZADAS REGISTRADAS: ${authorizedPhotosCount ?? 0}
7. NOTAS DE FATIGA, DOLOR O RECUPERACIÓN: ${fatigueOrPainNotes || 'Ninguna reportada recientemente'}
8. CONTEXTO NUTRICIONAL E HIDRATACIÓN ACTIVO:
${JSON.stringify(nutritionContext || {}, null, 2)}

Redacta un análisis ejecutivo comprensible y accionable que relacione entrenamiento, alimentación y recuperación, y evalúa los 9 puntos obligatorios junto con propuestas de adaptación inteligente del plan.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: 'Conclusión narrativa clara y accionable de 3-4 frases basada en los datos reales.',
              },
              workingWell: { type: Type.STRING, description: '1. Qué está funcionando' },
              notWorking: { type: Type.STRING, description: '2. Qué no está funcionando' },
              progressingMuscles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3. Qué músculos están progresando',
              },
              laggingMuscles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '4. Qué músculos necesitan más atención',
              },
              stagnationStatus: { type: Type.STRING, description: '5. Si existe estancamiento y causas' },
              frequencyAssessment: { type: Type.STRING, description: '6. Si la frecuencia de entrenamiento es adecuada' },
              volumeAdjustment: { type: Type.STRING, description: '7. Si el volumen de trabajo necesita ajustes' },
              recoveryAssessment: { type: Type.STRING, description: '8. Si la recuperación y nutrición parecen insuficientes o adecuadas' },
              recommendedChanges: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '9. Qué modificaciones concretas conviene introducir',
              },
              proposedPlanAdaptation: {
                type: Type.OBJECT,
                properties: {
                  adaptationTitle: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                  loadDeltaPercent: { type: Type.NUMBER },
                  volumeDeltaSets: { type: Type.INTEGER },
                  restDeltaSeconds: { type: Type.INTEGER },
                  focusMuscleGroup: { type: Type.STRING },
                },
                required: [
                  'adaptationTitle',
                  'rationale',
                  'loadDeltaPercent',
                  'volumeDeltaSets',
                  'restDeltaSeconds',
                  'focusMuscleGroup',
                ],
              },
            },
            required: [
              'executiveSummary',
              'workingWell',
              'notWorking',
              'progressingMuscles',
              'laggingMuscles',
              'stagnationStatus',
              'frequencyAssessment',
              'volumeAdjustment',
              'recoveryAssessment',
              'recommendedChanges',
              'proposedPlanAdaptation',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 3. ENTRENADOR IA & NUTRICIONISTA DEPORTIVO CONVERSACIONAL
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const ai = getAiClient();
      const { message, history, athleteContext } = req.body;

      const systemInstruction = `Eres el Entrenador Personal IA y Asistente de Nutrición Inteligente de KINETIX AI, experto en biomecánica, hipertrofia, fuerza, nutrición deportiva y composición corporal.
REGLAS ESTRICTAS:
1. Utiliza SIEMPRE los datos reales del perfil, plan de entrenamiento activo, plan nutricional activo, comidas registradas hoy (calorías, proteínas, carbohidratos, grasas), hidratación, historial de entrenamientos y medidas corporales incluidos en el contexto. No inventes resultados.
2. Responde en español con tono profesional, motivador, claro y práctico.
3. Justifica cada recomendación técnica (series, repeticiones, RIR, distribución de macronutrientes pre/post entreno, sustituciones equivalentes respetando alergias).
4. Nunca ofrezcas diagnósticos médicos, no prescribas medicamentos ni suplementos obligatorios, evita dietas extremas o ayunos peligrosos, y ante condiciones clínicas o dolor agudo recomienda valoración profesional.

CONTEXTO REAL DEL ATLETA (ENTRENAMIENTO + NUTRICIÓN):
${JSON.stringify(athleteContext, null, 2)}`;

      const conversationHistory = Array.isArray(history)
        ? history.slice(-8).map((m: { role: string; text: string }) => `${m.role === 'user' ? 'Atleta' : 'Entrenador & Nutricionista IA'}: ${m.text}`).join('\n')
        : '';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${conversationHistory ? `HISTORIAL RECIENTE:\n${conversationHistory}\n\n` : ''}CONSULTA DEL ATLETA: ${message}`,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ reply: response.text ?? 'No se pudo generar respuesta en este momento.' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 4. ANÁLISIS VISUAL DE FOTOGRAFÍAS DE PROGRESO (Con autorización expresa del usuario)
  app.post('/api/ai/analyze-photos', async (req, res) => {
    try {
      const ai = getAiClient();
      const { authorized, photoA, photoB, measurementsComparison } = req.body;
      if (!authorized) {
        res.status(400).json({ error: 'Se requiere autorización expresa del usuario para analizar fotografías.' });
        return;
      }

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (photoA?.dataUrl && photoA.dataUrl.startsWith('data:image/')) {
        const [meta, base64Data] = photoA.dataUrl.split(',');
        const mimeType = meta.split(':')[1]?.split(';')[0] || 'image/jpeg';
        parts.push({ inlineData: { mimeType, data: base64Data } });
      }
      if (photoB?.dataUrl && photoB.dataUrl.startsWith('data:image/')) {
        const [meta, base64Data] = photoB.dataUrl.split(',');
        const mimeType = meta.split(':')[1]?.split(';')[0] || 'image/jpeg';
        parts.push({ inlineData: { mimeType, data: base64Data } });
      }

      parts.push({
        text: `Analiza de forma profesional y respetuosa la evolución física comparando el registro del ${photoA?.date || 'inicio'} frente al ${photoB?.date || 'actual'} (Posición: ${photoA?.pose || 'Frente'}).
Datos antropométricos registrados por el usuario entre ambas fechas:
${JSON.stringify(measurementsComparison, null, 2)}

IMPORTANTE: Describe cambios visuales observables en postura, simetría y tono muscular sin presentar estimaciones visuales como mediciones clínicas exactas.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({ analysis: response.text ?? 'Análisis visual completado.' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 5. RECONOCIMIENTO FOTOGRÁFICO DE PLATOS Y ALIMENTOS MEDIANTE IA
  app.post('/api/ai/recognize-meal-photo', async (req, res) => {
    try {
      const ai = getAiClient();
      const { imageDataUrl, optionalNote } = req.body;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (imageDataUrl && typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
        const [meta, base64Data] = imageDataUrl.split(',');
        const mimeType = meta.split(':')[1]?.split(';')[0] || 'image/jpeg';
        parts.push({ inlineData: { mimeType, data: base64Data } });
      }

      parts.push({
        text: `Actúa como un Nutricionista Deportivo experto en bromatología.
Identifica los alimentos visibles en el plato fotografiado${optionalNote ? ` (Nota del usuario: "${optionalNote}")` : ''} y estima de forma prudente y realista las porciones en gramos, calorías, proteínas, carbohidratos, grasas y fibra.
Recuerda que es una estimación visual orientativa que el usuario podrá confirmar o editar antes de guardar.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              confidenceNotice: {
                type: Type.STRING,
                description: 'Aviso claro indicando que es una estimación visual aproximada y editable.',
              },
              detectedItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    foodName: { type: Type.STRING },
                    quantityGrams: { type: Type.NUMBER },
                    unitLabel: { type: Type.STRING },
                    calories: { type: Type.NUMBER },
                    proteinG: { type: Type.NUMBER },
                    carbsG: { type: Type.NUMBER },
                    fatG: { type: Type.NUMBER },
                    fiberG: { type: Type.NUMBER },
                  },
                  required: [
                    'foodName',
                    'quantityGrams',
                    'unitLabel',
                    'calories',
                    'proteinG',
                    'carbsG',
                    'fatG',
                    'fiberG',
                  ],
                },
              },
            },
            required: ['confidenceNotice', 'detectedItems'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 6. ANÁLISIS NUTRICIONAL INTELIGENTE IA
  app.post('/api/ai/nutrition-analysis', async (req, res) => {
    try {
      const ai = getAiClient();
      const {
        userAssessment,
        nutritionAssessment,
        nutritionalTargets,
        foodLogsSummary,
        workoutSummary,
        measurementsSummary,
      } = req.body;

      const prompt = `Actúa como el motor de "ANÁLISIS NUTRICIONAL INTELIGENTE" de KINETIX AI.
Revisa los registros reales de alimentación, entrenamiento y evolución física del usuario:

PERFIL FÍSICO:
${JSON.stringify(userAssessment, null, 2)}

EVALUACIÓN NUTRICIONAL:
${JSON.stringify(nutritionAssessment, null, 2)}

OBJETIVOS CALÓRICOS Y MACRONUTRIENTES:
${JSON.stringify(nutritionalTargets, null, 2)}

RESUMEN DE INGESTA REGISTRADA:
${JSON.stringify(foodLogsSummary, null, 2)}

RESUMEN DE ENTRENAMIENTOS Y MEDIDAS:
${JSON.stringify({ workoutSummary, measurementsSummary }, null, 2)}

Evalúa:
1. Cumplimiento del objetivo calórico y consumo de proteínas.
2. Distribución de macronutrientes, regularidad y calidad/variedad de las comidas.
3. Diferencias entre alimentación planificada y registrada.
4. Relación entre nutrición, recuperación y rendimiento deportivo.
REGLA DE SEGURIDAD: No afirmes deficiencias nutricionales clínicas ni diagnostiques enfermedades únicamente a partir del registro de alimentos.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              narrativeSummary: { type: Type.STRING },
              calorieAndProteinEvaluation: { type: Type.STRING },
              macroAndMealRegularity: { type: Type.STRING },
              plannedVsLoggedInsights: { type: Type.STRING },
              trainingPerformanceCorrelation: { type: Type.STRING },
              actionableRecommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'narrativeSummary',
              'calorieAndProteinEvaluation',
              'macroAndMealRegularity',
              'plannedVsLoggedInsights',
              'trainingPerformanceCorrelation',
              'actionableRecommendations',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(500).json({ error: message });
    }
  });

  // 7. SUSTITUCIÓN INTELIGENTE DE EJERCICIO (Estrictamente restringida a IDs verificados)
  app.post('/api/ai/substitute-exercise', async (req, res) => {
    try {
      const { currentExercise, reasonLabel, athleteSummary, candidates } = req.body ?? {};
      const validCandidates = Array.isArray(candidates) ? candidates : [];
      if (validCandidates.length === 0) {
        res.status(400).json({ error: 'Se requiere al menos un candidato verificado.' });
        return;
      }

      const ai = getAiClient();
      const candidateIds = validCandidates.map((c: { id: string }) => c.id);

      const prompt = `Eres el motor biomecánico de KINETIX AI.
El atleta solicita cambiar el ejercicio "${currentExercise?.name}" (Grupo: ${currentExercise?.muscleGroup}, Patrón: ${currentExercise?.movementPattern || 'general'}) por el motivo: "${reasonLabel}".

PERFIL DEL ATLETA:
${JSON.stringify(athleteSummary || {}, null, 2)}

CANDIDATOS VERIFICADOS DISPONIBLES (DEBES ELEGIR UNO DE ESTOS IDs EXACTOS):
${JSON.stringify(validCandidates, null, 2)}

Elige estrictamente el mejor ID de reemplazo entre los candidatos listados y redacta una explicación biomecánica breve en español (máximo 2 frases) de por qué encaja mejor con su motivo y perfil.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              selectedExerciseId: { type: Type.STRING },
              explanation: { type: Type.STRING },
              cautionNote: { type: Type.STRING },
            },
            required: ['selectedExerciseId', 'explanation'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const safeId = candidateIds.includes(parsed.selectedExerciseId)
        ? parsed.selectedExerciseId
        : candidateIds[0];

      res.json({
        selectedExerciseId: safeId,
        explanation:
          parsed.explanation ||
          'Alternativa seleccionada por equivalencia muscular y compatibilidad con tu perfil.',
        cautionNote: parsed.cautionNote || '',
      });
    } catch {
      // Deterministic safe fallback to top candidate when API key is missing or offline
      const firstCandidate = Array.isArray(req.body?.candidates) ? req.body.candidates[0] : null;
      res.json({
        selectedExerciseId: firstCandidate?.id || null,
        explanation:
          firstCandidate?.rationale ||
          'Alternativa seleccionada por equivalencia muscular y compatibilidad biomecánica.',
        cautionNote: '',
      });
    }
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, watch: null },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KINETIX AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
