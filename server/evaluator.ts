import type {
  ChallengeCategory,
  ExpectedAnswerFormat,
  FailureCategory,
  VisualTask,
} from '../src/shared/types.ts';

const WORD_TO_NUM: Record<string, number> = {
  zero: 0,
  none: 0,
  no: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

export function extractNormalizedInteger(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase();
  if (/^-?\d+$/.test(cleaned)) {
    return parseInt(cleaned, 10);
  }
  const numMatch = cleaned.match(/\b(\d+)\b/);
  if (numMatch) {
    return parseInt(numMatch[1], 10);
  }
  for (const [word, val] of Object.entries(WORD_TO_NUM)) {
    const regex = new RegExp(`\\b${word}\\b`, 'i');
    if (regex.test(cleaned)) {
      return val;
    }
  }
  return null;
}

export function extractNormalizedDecimal(raw: string): number | null {
  const cleaned = raw.replace(/%/g, '').trim();
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizePanelId(raw: string): string {
  const cleaned = raw.toUpperCase().trim();
  const rcMatch = cleaned.match(/R\s*(\d+)\s*[-_,:\s]*C\s*(\d+)/);
  if (rcMatch) {
    return `R${parseInt(rcMatch[1], 10)}-C${parseInt(rcMatch[2], 10)}`;
  }
  const rowColMatch = cleaned.match(/ROW\s*(\d+)\s*[,;\s]+COL(?:UMN)?\s*(\d+)/);
  if (rowColMatch) {
    return `R${parseInt(rowColMatch[1], 10)}-C${parseInt(rowColMatch[2], 10)}`;
  }
  return cleaned;
}

export function normalizePanelIdList(raw: string): string[] {
  const cleaned = raw.toUpperCase().trim();
  if (cleaned === 'NONE' || cleaned === '0' || cleaned === '') return [];
  const matches = [...cleaned.matchAll(/R\s*(\d+)\s*[-_,:\s]*C\s*(\d+)/g)];
  if (matches.length > 0) {
    const unique = new Set(matches.map((m) => `R${parseInt(m[1], 10)}-C${parseInt(m[2], 10)}`));
    return [...unique].sort();
  }
  const rowColMatches = [...cleaned.matchAll(/ROW\s*(\d+)\s*[,;\s]+COL(?:UMN)?\s*(\d+)/g)];
  if (rowColMatches.length > 0) {
    const unique = new Set(rowColMatches.map((m) => `R${parseInt(m[1], 10)}-C${parseInt(m[2], 10)}`));
    return [...unique].sort();
  }
  return [cleaned];
}

export function normalizeSectionId(raw: string): string {
  const cleaned = raw.toUpperCase().trim();
  const secMatch = cleaned.match(/(?:SEC(?:TION)?[\s_-]*)([A-F])/);
  if (secMatch) {
    return `SEC-${secMatch[1]}`;
  }
  if (/^[A-F]$/.test(cleaned)) {
    return `SEC-${cleaned}`;
  }
  return cleaned;
}

export function normalizeDefectTypeList(raw: string): string[] {
  const lower = raw.toLowerCase();
  if (lower.trim() === 'none') return [];
  const canonical: Array<{ key: string; aliases: string[] }> = [
    { key: 'dust', aliases: ['dust', 'dusty', 'soiling', 'sand'] },
    { key: 'cracked', aliases: ['cracked', 'crack', 'fracture', 'fractured'] },
    { key: 'broken', aliases: ['broken', 'shattered', 'missing'] },
    { key: 'discoloration', aliases: ['discoloration', 'discolored', 'hotspot', 'burn', 'yellowing'] },
  ];
  const found = new Set<string>();
  for (const item of canonical) {
    if (item.aliases.some((alias) => new RegExp(`\\b${alias}\\b`, 'i').test(lower))) {
      found.add(item.key);
    }
  }
  return [...found].sort();
}

export function normalizeDefectBreakdown(raw: string): Record<string, number> | null {
  const result: Record<string, number> = {
    dust: 0,
    cracked: 0,
    broken: 0,
    discoloration: 0,
  };
  const keys = ['dust', 'cracked', 'broken', 'discoloration'];
  let matchedAny = false;
  for (const k of keys) {
    const re = new RegExp(`(?:${k}|${k === 'dust' ? 'dusty' : k === 'discoloration' ? 'discolored' : k})\\s*[:=]\\s*(\\d+)`, 'i');
    const m = raw.match(re);
    if (m) {
      result[k] = parseInt(m[1], 10);
      matchedAny = true;
    }
  }
  return matchedAny ? result : null;
}

export interface ScoredEvaluation {
  isCorrect: boolean;
  correctnessScore: number;
  failureCategory: FailureCategory;
}

function classifyFailure(
  category: ChallengeCategory,
  expectedFormat: ExpectedAnswerFormat,
  isValidStatus: boolean
): FailureCategory {
  if (!isValidStatus) return 'invalid_or_unsupported_format';
  if (category === 'Visual Counting') return 'incorrect_counting';
  if (category === 'Defect Localization' || expectedFormat === 'panel_id' || expectedFormat === 'panel_id_list') {
    return 'wrong_localization';
  }
  if (category === 'Visual Classification') return 'defect_category_confusion';
  if (category === 'Challenging Conditions') return 'shadow_defect_confusion';
  if (category === 'Multi-step Reasoning' || category === 'Visual Comparison') {
    return 'multistep_calculation_error';
  }
  return 'invalid_or_unsupported_format';
}

export function scoreModelResponse(
  task: VisualTask,
  parsedAnswer: string,
  status: 'completed' | 'invalid_response' | 'api_error' | 'demo_baseline'
): ScoredEvaluation {
  if (status === 'invalid_response' || status === 'api_error' || !parsedAnswer.trim()) {
    return {
      isCorrect: false,
      correctnessScore: 0,
      failureCategory: 'invalid_or_unsupported_format',
    };
  }

  const ref = task.referenceAnswer.trim();
  let isCorrect = false;

  switch (task.expectedFormat) {
    case 'integer': {
      const predNum = extractNormalizedInteger(parsedAnswer);
      const refNum = extractNormalizedInteger(ref);
      isCorrect = predNum !== null && refNum !== null && predNum === refNum;
      break;
    }
    case 'decimal': {
      const predDec = extractNormalizedDecimal(parsedAnswer);
      const refDec = extractNormalizedDecimal(ref);
      isCorrect = predDec !== null && refDec !== null && Math.abs(predDec - refDec) <= 0.15;
      break;
    }
    case 'panel_id': {
      isCorrect = normalizePanelId(parsedAnswer) === normalizePanelId(ref);
      break;
    }
    case 'panel_id_list': {
      const predList = normalizePanelIdList(parsedAnswer);
      const refList = normalizePanelIdList(ref);
      isCorrect =
        predList.length === refList.length && predList.every((val, idx) => val === refList[idx]);
      break;
    }
    case 'section_id': {
      isCorrect = normalizeSectionId(parsedAnswer) === normalizeSectionId(ref);
      break;
    }
    case 'defect_type_list': {
      const predTypes = normalizeDefectTypeList(parsedAnswer);
      const refTypes = normalizeDefectTypeList(ref);
      isCorrect =
        predTypes.length === refTypes.length && predTypes.every((val, idx) => val === refTypes[idx]);
      break;
    }
    case 'defect_breakdown': {
      const predMap = normalizeDefectBreakdown(parsedAnswer);
      const refMap = normalizeDefectBreakdown(ref);
      isCorrect =
        predMap !== null &&
        refMap !== null &&
        predMap.dust === refMap.dust &&
        predMap.cracked === refMap.cracked &&
        predMap.broken === refMap.broken &&
        predMap.discoloration === refMap.discoloration;
      break;
    }
    default: {
      isCorrect = parsedAnswer.trim().toLowerCase() === ref.toLowerCase();
    }
  }

  return {
    isCorrect,
    correctnessScore: isCorrect ? 1 : 0,
    failureCategory: isCorrect ? 'none' : classifyFailure(task.category, task.expectedFormat, true),
  };
}

/**
 * Generates a clearly-labeled deterministic demonstration baseline response
 * ONLY when the user explicitly selects Demo Mode (Sample Baseline).
 * Deliberately simulates realistic human-like VLM error profiles on harder tasks
 * (e.g. occasional +/-1 counting drift or shadow confusion on Expert tasks) so
 * demonstration metrics remain realistic and distinguishable from real Gemini calls.
 */
export function generateDemoBaselineOutput(task: VisualTask): {
  parsedAnswer: string;
  parsedExplanation: string;
  selfReportedConfidence: number;
  latencyMs: number;
} {
  // Deterministic hash from taskId so repeated demo runs on same task are consistent
  let hash = 0;
  for (let i = 0; i < task.taskId.length; i++) {
    hash = (hash * 31 + task.taskId.charCodeAt(i)) >>> 0;
  }
  const passThreshold =
    task.difficulty === 'Easy'
      ? 90
      : task.difficulty === 'Medium'
      ? 72
      : task.difficulty === 'Hard'
      ? 55
      : 42;
  const shouldPass = hash % 100 < passThreshold;

  if (shouldPass) {
    return {
      parsedAnswer: task.referenceAnswer,
      parsedExplanation: `[Demo Baseline] Simulated visual inspection match for ${task.category} (${task.difficulty}).`,
      selfReportedConfidence: Number((0.76 + (hash % 20) / 100).toFixed(2)),
      latencyMs: 140 + (hash % 180),
    };
  }

  // Produce a realistic mistake for error analysis demonstration
  let wrongAnswer = task.referenceAnswer;
  if (task.expectedFormat === 'integer') {
    const val = parseInt(task.referenceAnswer, 10) || 0;
    wrongAnswer = String(Math.max(0, val + (hash % 2 === 0 ? 1 : -1)));
  } else if (task.expectedFormat === 'panel_id') {
    const m = task.referenceAnswer.match(/R(\d+)-C(\d+)/);
    if (m) {
      const r = Math.max(1, parseInt(m[1], 10) + 1);
      const c = Math.max(1, parseInt(m[2], 10));
      wrongAnswer = `R${r}-C${c}`;
    } else {
      wrongAnswer = 'R1-C1';
    }
  } else if (task.expectedFormat === 'section_id') {
    wrongAnswer = task.referenceAnswer === 'SEC-A' ? 'SEC-B' : 'SEC-A';
  } else {
    wrongAnswer = 'Unable to isolate under partial shadow';
  }

  return {
    parsedAnswer: wrongAnswer,
    parsedExplanation: `[Demo Baseline] Simulated baseline error on ${task.difficulty} ${task.category} task.`,
    selfReportedConfidence: Number((0.61 + (hash % 25) / 100).toFixed(2)),
    latencyMs: 180 + (hash % 210),
  };
}
