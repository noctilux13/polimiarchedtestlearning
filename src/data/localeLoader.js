import zhLocale from './locales/zh.js';

const localeCache = {
  zh: zhLocale
};

const inFlight = new Map();

export function getCachedLocale(lang) {
  return localeCache[lang] || null;
}

export function getCachedLocaleSnapshot() {
  return { ...localeCache };
}

export async function loadLocale(lang) {
  if (!lang || localeCache[lang]) {
    return localeCache[lang] || zhLocale;
  }

  if (inFlight.has(lang)) {
    return inFlight.get(lang);
  }

  let loaderPromise;
  switch (lang) {
    case 'en':
      loaderPromise = import('./locales/en.js');
      break;
    case 'it':
      loaderPromise = import('./locales/it.js');
      break;
    case 'es':
      loaderPromise = import('./locales/es.js');
      break;
    case 'zh-TW':
      loaderPromise = import('./locales/zh-TW.js');
      break;
    default:
      return zhLocale;
  }

  const request = loaderPromise
    .then((mod) => {
      const data = mod.default || mod;
      localeCache[lang] = data;
      return data;
    })
    .finally(() => {
      inFlight.delete(lang);
    });

  inFlight.set(lang, request);
  return request;
}
