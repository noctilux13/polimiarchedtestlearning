// Backward-compatible barrel combining the split locale bundles.
// Browser app code uses src/data/localeLoader.js for on-demand loading;
// synchronous callers/tests can still import { localizedContent } from here.
import zh from './locales/zh.js';
import zhTW from './locales/zh-TW.js';
import en from './locales/en.js';
import it from './locales/it.js';
import es from './locales/es.js';

export const localizedContent = {
  zh,
  'zh-TW': zhTW,
  en,
  it,
  es
};
