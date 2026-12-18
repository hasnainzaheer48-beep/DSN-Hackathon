import { GoogleGenAI, Type } from '@google/genai';
import { config } from '../config.js';
import { planJsonSchema } from '../schemas/planSchema.js';
import { MOCK_EXTRACTED_PLAN, MOCK_IMAGE_EXTRACTED_PLAN } from '../data/sampleData.js';

const SYSTEM_INSTRUCTION =
  "You are a clinical documentation assistant. Convert the discharge summary or prescription into the required JSON. Only use information present in the source. If something is missing, leave it empty or null. Write patient-facing text in simple, friendly language at a 6th-grade reading level. Do not diagnose or add medical advice beyond the source. For each medicine, set confidence to 'high' if clearly readable or 'low' if handwriting or print is unclear, add a short note explaining what is unclear, and leave unreadable dose or times empty. NEVER guess or invent a medicine, dose, or frequency you cannot read. Put anything you could not read into unreadable_parts. Generate 3 to 5 daily check-in questions relevant to the condition using only yes_no, scale_1_10, or number types, reusing these ids where relevant: fever, wound_redness, chest_pain, shortness_of_breath, breathlessness, pain_level, vomiting, dizziness, cough_worsening, temperature, bleeding. Do not assign risk levels.";

// Response schema passed to Gemini structured output so model output matches planJsonSchema
const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    condition: { type: Type.STRING, description: 'Short name of diagnosis or procedure' },
    summary_plain: {
      type: Type.STRING,
      description: '2-3 sentences in simple language at a 6th-grade reading level',
    },
    medicines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          dose: { type: Type.STRING },
          times: { type: Type.ARRAY, items: { type: Type.STRING } },
          instructions: { type: Type.STRING },
          confidence: { type: Type.STRING, enum: ['high', 'low'] },
          note: { type: Type.STRING, nullable: true },
        },
        required: ['name', 'dose', 'times', 'instructions', 'confidence'],
      },
    },
    care_instructions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: ['diet', 'wound_care', 'activity', 'other'],
          },
          text: { type: Type.STRING },
        },
        required: ['category', 'text'],
      },
    },
    follow_up: {
      type: Type.OBJECT,
      properties: {
        date_or_timeframe: { type: Type.STRING, nullable: true },
        with: { type: Type.STRING, nullable: true },
      },
      required: ['date_or_timeframe', 'with'],
    },
    warning_signs: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    unreadable_parts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    checkin_questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Unique snake_case identifier' },
          text: { type: Type.STRING, description: 'Plain-language daily check-in question' },
          type: { type: Type.STRING, enum: ['yes_no', 'scale_1_10', 'number'] },
          red_flag_hint: {
            type: Type.STRING,
            description: 'Short explanation of why this question matters (informational only)',
          },
        },
        required: ['id', 'text', 'type', 'red_flag_hint'],
      },
    },
  },
  required: [
    'condition',
    'summary_plain',
    'medicines',
    'care_instructions',
    'follow_up',
    'warning_signs',
    'unreadable_parts',
    'checkin_questions',
  ],
};

async function callGeminiOnce(ai, contents) {
  const response = await ai.models.generateContent({
    model: config.geminiModel,
    contents,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
    },
  });
  return response.text || '';
}

async function runExtractionWithRetry({ buildContents, mockPlan }) {
  if (config.useMockGemini || !config.geminiApiKey) {
    const validatedMock = planJsonSchema.parse(mockPlan);
    return { plan: validatedMock, source: 'mock' };
  }

  const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });

  let rawText = '';
  try {
    rawText = await callGeminiOnce(ai, buildContents());
  } catch (apiErr) {
    console.warn('Gemini API call failed, falling back to mock plan:', apiErr.message);
    const validatedMock = planJsonSchema.parse(mockPlan);
    return { plan: validatedMock, source: 'mock_fallback' };
  }

  // Validate with Zod; on parse/validation failure, retry once with the validation error appended
  let validationError = null;
  try {
    const parsedJson = JSON.parse(rawText);
    const validated = planJsonSchema.safeParse(parsedJson);
    if (validated.success) {
      return { plan: validated.data, source: 'gemini' };
    }
    validationError = JSON.stringify(validated.error.issues);
  } catch (parseErr) {
    validationError = `Invalid JSON: ${parseErr.message}`;
  }

  let retryText = '';
  try {
    retryText = await callGeminiOnce(ai, buildContents(validationError));
  } catch (retryApiErr) {
    console.warn('Gemini retry API call failed, falling back to mock plan:', retryApiErr.message);
    const validatedMock = planJsonSchema.parse(mockPlan);
    return { plan: validatedMock, source: 'mock_fallback' };
  }

  try {
    const retryParsed = JSON.parse(retryText);
    const retryValidated = planJsonSchema.safeParse(retryParsed);
    if (retryValidated.success) {
      return { plan: retryValidated.data, source: 'gemini' };
    }
    const err = new Error('Gemini output failed schema validation after retry');
    err.status = 502;
    err.details = retryValidated.error.issues;
    throw err;
  } catch (err) {
    if (err.status === 502) throw err;
    const parseFailure = new Error('Gemini returned invalid JSON after retry');
    parseFailure.status = 502;
    throw parseFailure;
  }
}

export async function extractCarePlanFromSummary(summaryText) {
  return runExtractionWithRetry({
    mockPlan: MOCK_EXTRACTED_PLAN,
    buildContents: (validationError) => {
      const basePrompt = `Discharge summary:\n\n${summaryText}`;
      if (!validationError) return basePrompt;
      return `${basePrompt}\n\nYour previous response failed schema validation with this error:\n${validationError}\nPlease fix all validation errors and return valid JSON matching the schema.`;
    },
  });
}

export async function extractFromImage(buffer, mimeType) {
  const base64Data = buffer.toString('base64');
  return runExtractionWithRetry({
    mockPlan: MOCK_IMAGE_EXTRACTED_PLAN,
    buildContents: (validationError) => {
      const instruction = validationError
        ? `Extract the structured care plan from this prescription or discharge summary image.\n\nYour previous response failed schema validation with this error:\n${validationError}\nPlease fix all validation errors and return valid JSON matching the schema.`
        : 'Extract the structured care plan from this prescription or discharge summary image. Flag unclear handwritten or smudged medicines with confidence "low" and leave unclear doses or times empty rather than guessing.';
      return [
        { text: instruction },
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
      ];
    },
  });
}

function buildDeterministicFallbackSummary(metrics) {
  const adherenceText =
    metrics.adherence_percentage === null
      ? 'No scheduled medicine doses have been recorded yet'
      : `Overall medicine adherence is ${metrics.adherence_percentage}% (${metrics.doses_taken} of ${metrics.doses_total} doses taken)`;
  const riskText =
    metrics.highest_risk_level === 'none'
      ? 'no risk alerts have been triggered'
      : `the highest risk level reached is ${metrics.highest_risk_level.toUpperCase()} with ${metrics.alerts_count} alert(s) raised`;
  return `${metrics.patient_name} is on Day ${metrics.current_day} of ${metrics.follow_up_days} for ${metrics.condition}, with ${metrics.checkins_completed} completed check-in(s) and ${metrics.checkins_missed} missed check-in(s). ${adherenceText}, and ${riskText}.`;
}

export async function summarizeReportNumbers(metrics) {
  if (config.useMockGemini || !config.geminiApiKey) {
    return { summary: buildDeterministicFallbackSummary(metrics), source: 'mock' };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
    const response = await ai.models.generateContent({
      model: config.geminiModel,
      contents: `Computed patient follow-up metrics (JSON):\n${JSON.stringify(metrics)}`,
      config: {
        systemInstruction:
          'Write 2 to 3 plain-language sentences summarizing this patient follow-up report strictly from the provided JSON numbers. Do not invent, extrapolate, or alter any number or clinical fact.',
        temperature: 0.2,
      },
    });
    const text = (response.text || '').trim();
    if (text) {
      return { summary: text, source: 'gemini' };
    }
  } catch (err) {
    console.warn('Gemini report summary failed, using deterministic fallback:', err.message);
  }

  return { summary: buildDeterministicFallbackSummary(metrics), source: 'mock_fallback' };
}
