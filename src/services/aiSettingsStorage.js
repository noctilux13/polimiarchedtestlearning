/**
 * Lightweight localStorage & input sanitization helpers for AI & Practice settings.
 * Decoupled from questionBankService / archedQuestionBank so Settings and lightweight UI
 * can read/persist preferences without pulling the 756 KB question bank bundle.
 */

export const AI_SETTINGS_KEY = 'arched_ai_settings';
export const PRACTICE_CONFIG_KEY = 'arched_practice_config';

/**
 * XSS & HTML Tag Sanitizer
 */
export function sanitizeInput(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+on\w+=[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/javascript\s*:/gi, '')
    .trim();
}

/**
 * Prototype pollution safe shallow/deep sanitizer with BigInt & circular reference handling
 */
export function sanitizeObject(obj, seen = new WeakSet()) {
  if (typeof obj === 'bigint') {
    const num = Number(obj);
    return Number.isSafeInteger(num) ? num : obj.toString();
  }
  if (!obj || typeof obj !== 'object') return obj;
  if (seen.has(obj)) return undefined;
  seen.add(obj);

  if (Array.isArray(obj)) return obj.map(item => sanitizeObject(item, seen));
  const clean = Object.create(null);
  for (const key of Object.keys(obj)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    clean[key] = sanitizeObject(obj[key], seen);
  }
  return clean;
}

/**
 * Retrieves AI Settings from LocalStorage
 */
export function getAISettings() {
  try {
    const raw = globalThis.localStorage?.getItem(AI_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // fallback to legacy keys
  }

  const legacyKey = (globalThis.localStorage?.getItem('aiApiKey') || globalThis.localStorage?.getItem('groqApiKey') || '').trim();
  const legacyEndpoint = (globalThis.localStorage?.getItem('aiApiEndpoint') || '').trim();
  const legacyModel = (globalThis.localStorage?.getItem('aiApiModel') || '').trim();

  let provider = 'gemini';
  if (legacyKey.startsWith('AIzaSy')) {
    provider = 'gemini';
  } else if (legacyKey.startsWith('sk-') && !legacyEndpoint.includes('deepseek')) {
    provider = 'openai';
  } else if (legacyEndpoint && !legacyEndpoint.includes('googleapis.com')) {
    provider = 'custom';
  }

  return {
    provider,
    apiKey: legacyKey,
    model: legacyModel || (provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'),
    customEndpoint: legacyEndpoint || '',
    temperature: 0.7
  };
}

/**
 * Persists AI Settings to LocalStorage with backward compatibility sync
 */
export function saveAISettings(settings = {}) {
  const clean = sanitizeObject(settings);
  try {
    globalThis.localStorage?.setItem(AI_SETTINGS_KEY, JSON.stringify(clean));
    if (clean.apiKey !== undefined) globalThis.localStorage?.setItem('aiApiKey', clean.apiKey || '');
    if (clean.customEndpoint !== undefined) globalThis.localStorage?.setItem('aiApiEndpoint', clean.customEndpoint || '');
    if (clean.model !== undefined) globalThis.localStorage?.setItem('aiApiModel', clean.model || '');
  } catch (err) {
    console.error('Failed to save AI settings:', err);
  }
  return clean;
}

/**
 * Retrieves Practice Configuration
 */
export function getPracticeConfig() {
  const defaults = {
    mode: 'exam_simulator',
    quizQuestionCount: 10,
    examQuestionCount: 20,
    examTimeLimitMinutes: 30,
    negativeScoring: true,
    categoryFilter: '',
    difficultyFilter: 0,
    shuffleOptions: true,
    immediateFeedback: false
  };

  try {
    const raw = globalThis.localStorage?.getItem(PRACTICE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaults, ...parsed };
    }
  } catch {
    // return defaults
  }
  return defaults;
}
