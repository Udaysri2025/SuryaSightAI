import { GoogleGenAI, Type } from '@google/genai';
import type { ExpectedAnswerFormat } from '../src/shared/types.ts';

export const SUPPORTED_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Flash)',
    provider: 'Google Gemini API',
    tier: 'standard',
    isDemo: false,
    description: 'Fast multimodal vision-language evaluation model.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    provider: 'Google Gemini API',
    tier: 'standard',
    isDemo: false,
    description: 'Low-latency lightweight multimodal model.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Pro)',
    provider: 'Google Gemini API',
    tier: 'paid',
    isDemo: false,
    description: 'High-reasoning multimodal model (requires billing-enabled API key).',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    provider: 'Google Gemini API',
    tier: 'paid',
    isDemo: false,
    description: 'Deep-reasoning multimodal model (requires billing-enabled API key).',
  },
  {
    id: 'demo-baseline-v1',
    label: 'Demo Mode (Sample Baseline)',
    provider: 'Simulated Baseline (Offline)',
    tier: 'demo',
    isDemo: true,
    description: 'Clearly labeled deterministic demonstration responses when API is unavailable.',
  },
] as const;

export function hasServerGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

function getFormatInstruction(expectedFormat: ExpectedAnswerFormat): string {
  switch (expectedFormat) {
    case 'integer':
      return 'Return ONLY an integer string in "answer" (e.g. "4").';
    case 'decimal':
      return 'Return ONLY a decimal or percentage number string in "answer" (e.g. "12.5").';
    case 'panel_id':
      return 'Return ONLY the exact panel ID in format R<row>-C<col> in "answer" (e.g. "R3-C7").';
    case 'panel_id_list':
      return 'Return a comma-separated list of exact panel IDs sorted in row-major order in "answer" (e.g. "R2-C3, R5-C8") or "None" if zero.';
    case 'section_id':
      return 'Return ONLY the section identifier in "answer" (e.g. "SEC-A").';
    case 'defect_type_list':
      return 'Return a comma-separated sorted list of defect categories present from [dust, cracked, broken, discoloration] in "answer" (e.g. "cracked, dust").';
    case 'defect_breakdown':
      return 'Return counts per defect category in "answer" using exact key=value comma format: "dust=N, cracked=N, broken=N, discoloration=N".';
    default:
      return 'Provide a concise exact answer string in "answer".';
  }
}

export interface VisionEvaluationResult {
  rawResponse: string;
  parsedAnswer: string;
  parsedExplanation: string;
  selfReportedConfidence: number | null;
  promptSent: string;
  latencyMs: number;
  modelVersion: string;
  isDemo: boolean;
  status: 'completed' | 'invalid_response' | 'api_error' | 'demo_baseline';
  errorMessage?: string;
}

export async function runGeminiVisionEvaluation(params: {
  modelId: string;
  imageBase64: string;
  questionText: string;
  expectedFormat: ExpectedAnswerFormat;
}): Promise<VisionEvaluationResult> {
  const formatHint = getFormatInstruction(params.expectedFormat);
  const promptText = [
    'You are being evaluated on a synthetic visual inspection benchmark image.',
    'Inspect ONLY the provided image carefully. Rows are labeled R1, R2... along the left edge, columns C1, C2... along the top edge, and sections SEC-A, SEC-B... with boundary frames.',
    `Question: ${params.questionText}`,
    `Answer formatting rule: ${formatHint}`,
    'Respond strictly with a JSON object containing "answer" (string), "explanation" (short string describing visual evidence), and "confidence" (number from 0 to 1).',
  ].join('\n');

  const startTime = Date.now();

  if (params.modelId === 'demo-baseline-v1') {
    throw new Error('USE_DEMO_ENDPOINT');
  }

  if (!hasServerGeminiKey()) {
    return {
      rawResponse: '',
      parsedAnswer: '',
      parsedExplanation: '',
      selfReportedConfidence: null,
      promptSent: promptText,
      latencyMs: Date.now() - startTime,
      modelVersion: params.modelId,
      isDemo: false,
      status: 'api_error',
      errorMessage:
        'GEMINI_API_KEY is not configured in Settings > Secrets. Add your API key or select Demo Mode (Sample Baseline) to test the evaluation pipeline.',
    };
  }

  const base64Payload = params.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  try {
    const response = await ai.models.generateContent({
      model: params.modelId,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'image/png',
              data: base64Payload,
            },
          },
          {
            text: promptText,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a precision visual inspection model. Inspect the image carefully and output valid JSON matching the schema. Do not guess wildly; report what you observe.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: 'Concise normalized final answer matching the requested format.',
            },
            explanation: {
              type: Type.STRING,
              description: 'Short explanation citing visual observations from the image.',
            },
            confidence: {
              type: Type.NUMBER,
              description: 'Self-reported confidence between 0.0 and 1.0.',
            },
          },
          required: ['answer', 'explanation', 'confidence'],
        },
      },
    });

    const latencyMs = Date.now() - startTime;
    const rawText = (response.text ?? '').trim();

    if (!rawText) {
      return {
        rawResponse: '',
        parsedAnswer: '',
        parsedExplanation: '',
        selfReportedConfidence: null,
        promptSent: promptText,
        latencyMs,
        modelVersion: response.modelVersion || params.modelId,
        isDemo: false,
        status: 'invalid_response',
        errorMessage: 'Model returned an empty response.',
      };
    }

    try {
      const parsed = JSON.parse(rawText) as {
        answer?: unknown;
        explanation?: unknown;
        confidence?: unknown;
      };
      const answerStr = parsed.answer !== undefined && parsed.answer !== null ? String(parsed.answer).trim() : '';
      const explanationStr =
        parsed.explanation !== undefined && parsed.explanation !== null ? String(parsed.explanation).trim() : '';
      const conf =
        typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
          ? Math.max(0, Math.min(1, parsed.confidence))
          : null;

      return {
        rawResponse: rawText,
        parsedAnswer: answerStr,
        parsedExplanation: explanationStr,
        selfReportedConfidence: conf,
        promptSent: promptText,
        latencyMs,
        modelVersion: response.modelVersion || params.modelId,
        isDemo: false,
        status: answerStr ? 'completed' : 'invalid_response',
        errorMessage: answerStr ? undefined : 'JSON response did not contain a valid "answer" field.',
      };
    } catch {
      return {
        rawResponse: rawText,
        parsedAnswer: rawText.slice(0, 120),
        parsedExplanation: 'Model output was not valid JSON.',
        selfReportedConfidence: null,
        promptSent: promptText,
        latencyMs,
        modelVersion: response.modelVersion || params.modelId,
        isDemo: false,
        status: 'invalid_response',
        errorMessage: 'Response failed structured JSON parsing.',
      };
    }
  } catch (err: unknown) {
    const latencyMs = Date.now() - startTime;
    const message = err instanceof Error ? err.message : String(err);
    let friendly = message;
    if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
      friendly = 'API key error: please check GEMINI_API_KEY in Settings > Secrets.';
    } else if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      friendly = `Rate limit or paid-tier quota exceeded for ${params.modelId}. Try gemini-4-hydrogen or check Settings > Secrets.`;
    }
    return {
      rawResponse: '',
      parsedAnswer: '',
      parsedExplanation: '',
      selfReportedConfidence: null,
      promptSent: promptText,
      latencyMs,
      modelVersion: params.modelId,
      isDemo: false,
      status: 'api_error',
      errorMessage: friendly,
    };
  }
}
