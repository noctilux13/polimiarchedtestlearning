import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { getAllCustomImages, saveCustomImage, deleteCustomImage, clearAllCustomImages } from '../utils/imageStorage';
import { translations, LANGUAGES } from '../i18n/translations';
import { getCachedLocaleSnapshot, loadLocale } from '../data/localeLoader';
import { formatArtworkTitle as formatTitleHelper, getArtworkTitleParts as getTitlePartsHelper } from '../utils/artworkTitle';
import { AppContext } from './appContextValue';

export const AppProvider = ({ children }) => {
  const initialKey = localStorage.getItem('aiApiKey') || localStorage.getItem('groqApiKey') || '';
  const [apiKey, setApiKey] = useState(initialKey);
  const [apiEndpoint, setApiEndpoint] = useState(() => {
    const saved = localStorage.getItem('aiApiEndpoint');
    if (saved) return saved;
    if (initialKey.startsWith('gsk_')) return 'https://api.groq.com/openai/v1';
    return 'https://api.deepseek.com/v1';
  });
  const [apiModel, setApiModel] = useState(() => {
    const saved = localStorage.getItem('aiApiModel');
    if (saved && !saved.includes('llama3') && !saved.includes('llama-3.3') && !saved.includes('llama-3.1') && !saved.includes('mixtral') && !saved.includes('gemma')) return saved;
    if (initialKey.startsWith('gsk_')) return 'openai/gpt-oss-120b';
    return 'deepseek-chat';
  });
  const [cfWorkerUrl, setCfWorkerUrl] = useState(localStorage.getItem('cfWorkerUrl') || '');
  const [language, setLanguageState] = useState(() => localStorage.getItem('app_lang') || 'zh');
  const [archedTrack, setArchedTrackState] = useState(() => {
    const saved = localStorage.getItem('arched_track');
    return saved === 'it' ? 'it' : 'en';
  });

  const setArchedTrack = useCallback((track) => {
    const next = track === 'it' ? 'it' : 'en';
    setArchedTrackState(next);
    try {
      localStorage.setItem('arched_track', next);
    } catch {}
  }, []);
  
  const [theme, setThemeState] = useState(() => localStorage.getItem('app_theme') || 'light');
  const [systemIsDark, setSystemIsDark] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => setSystemIsDark(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const resolvedTheme = theme === 'auto' ? (systemIsDark ? 'dark' : 'light') : theme;
  const isDark = resolvedTheme === 'dark';

  const isInitialThemeMount = useRef(true);

  useEffect(() => {
    if (isInitialThemeMount.current) {
      isInitialThemeMount.current = false;
      document.documentElement.setAttribute('data-theme', resolvedTheme);
      return;
    }

    document.documentElement.setAttribute('data-theme-transitioning', 'true');
    document.documentElement.setAttribute('data-theme', resolvedTheme);

    const timer = setTimeout(() => {
      document.documentElement.removeAttribute('data-theme-transitioning');
    }, 380);

    return () => clearTimeout(timer);
  }, [resolvedTheme]);

  const setTheme = useCallback((newTheme) => {
    setThemeState(newTheme);
    localStorage.setItem('app_theme', newTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = (prev === 'dark' || (prev === 'auto' && systemIsDark)) ? 'light' : 'dark';
      localStorage.setItem('app_theme', next);
      return next;
    });
  }, [systemIsDark]);

  const setLanguage = useCallback((lang) => {
    setLanguageState(lang);
    localStorage.setItem('app_lang', lang);
  }, []);

  // Translation helper function for UI strings
  const t = useCallback((path, fallback = '') => {
    const langDict = translations[language] || translations.zh;
    const parts = path.split('.');
    let current = langDict;
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        // Fallback to English, then Chinese, then provided fallback
        let fallbackVal = translations.en;
        for (const p of parts) {
          if (fallbackVal && typeof fallbackVal === 'object' && p in fallbackVal) {
            fallbackVal = fallbackVal[p];
          } else {
            fallbackVal = null;
            break;
          }
        }
        return fallbackVal || fallback || path;
      }
    }
    return typeof current === 'string' ? current : (fallback || path);
  }, [language]);

  const [localeMap, setLocaleMap] = useState(() => getCachedLocaleSnapshot());

  useEffect(() => {
    if (!language || language === 'zh' || localeMap[language]) return;
    let cancelled = false;
    loadLocale(language)
      .then((data) => {
        if (!cancelled && data) {
          setLocaleMap(prev => (prev[language] === data ? prev : { ...prev, [language]: data }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [language, localeMap]);

  // Content localization helper for dynamic entities (movements, artists, artworks)
  const l = useCallback((item, field, category = 'artworks') => {
    if (!item) return '';
    
    // Check in loaded locale dictionary for current language
    const currentDict = localeMap[language] || (language === 'zh-TW' ? localeMap.zh : null);
    if (currentDict) {
      if (currentDict[category] && currentDict[category][item.id] && currentDict[category][item.id][field]) {
        return currentDict[category][item.id][field];
      }
      if (currentDict[item.id] && currentDict[item.id][field]) {
        return currentDict[item.id][field];
      }
    }

    // Fallback to zh for zh-TW partial coverage
    if (language === 'zh-TW' && localeMap.zh) {
      const zhDict = localeMap.zh;
      if (zhDict[category] && zhDict[category][item.id] && zhDict[category][item.id][field]) {
        return zhDict[category][item.id][field];
      }
    }

    // If not found, check English dictionary when loaded
    if (language !== 'en' && localeMap.en) {
      const enDict = localeMap.en;
      if (enDict[category] && enDict[category][item.id] && enDict[category][item.id][field]) {
        return enDict[category][item.id][field];
      }
    }

    // Direct object property fallbacks
    return item[`${field}_${language}`] || item[`${field}_zh`] || item[`${field}_en`] || item[field] || '';
  }, [language, localeMap]);

  const lArray = useCallback((item, field, category = 'artworks') => {
    if (!item) return [];
    
    const currentDict = localeMap[language] || (language === 'zh-TW' ? localeMap.zh : null);
    if (currentDict) {
      if (currentDict[category] && currentDict[category][item.id] && currentDict[category][item.id][field]) {
        return currentDict[category][item.id][field];
      }
      if (currentDict[item.id] && currentDict[item.id][field]) {
        return currentDict[item.id][field];
      }
    }

    if (language === 'zh-TW' && localeMap.zh) {
      const zhDict = localeMap.zh;
      if (zhDict[category] && zhDict[category][item.id] && zhDict[category][item.id][field]) {
        return zhDict[category][item.id][field];
      }
    }

    if (language !== 'en' && localeMap.en) {
      const enDict = localeMap.en;
      if (enDict[category] && enDict[category][item.id] && enDict[category][item.id][field]) {
        return enDict[category][item.id][field];
      }
    }

    return item[`${field}_${language}`] || item[`${field}_zh`] || item[`${field}_en`] || item[field] || [];
  }, [language, localeMap]);

  const formatArtworkTitle = useCallback((artwork, overrides = {}) => {
    return formatTitleHelper(artwork, {
      archedTrack: overrides.archedTrack || archedTrack,
      language: overrides.language || language
    });
  }, [archedTrack, language]);

  const getArtworkTitleParts = useCallback((artwork, overrides = {}) => {
    return getTitlePartsHelper(artwork, {
      archedTrack: overrides.archedTrack || archedTrack,
      language: overrides.language || language
    });
  }, [archedTrack, language]);

  const [progress, setProgress] = useState(() => {
    const defaults = {
      viewedArtworks: [],
      favorites: [],
      quizScores: [],
      masteryLevel: 0,
      examHistory: [],
      domainStats: {},
      wrongQuestions: {},
      srsCards: {}
    };
    try {
      const savedRaw = localStorage.getItem('artProgress');
      const parsed = savedRaw ? JSON.parse(savedRaw) : {};
      // Migrate legacy 'progress' key (from pre-unified ExamSimulator) if present
      let legacyExamHistory = [];
      try {
        const legacyRaw = localStorage.getItem('progress');
        if (legacyRaw) {
          const legacyParsed = JSON.parse(legacyRaw);
          if (Array.isArray(legacyParsed?.examHistory)) {
            legacyExamHistory = legacyParsed.examHistory;
          }
        }
      } catch {}

      const mergedExamHistory = Array.isArray(parsed.examHistory) ? [...parsed.examHistory] : [];
      const seenDates = new Set(mergedExamHistory.map(e => e.date));
      legacyExamHistory.forEach(item => {
        if (item && item.date && !seenDates.has(item.date)) {
          mergedExamHistory.push(item);
          seenDates.add(item.date);
        }
      });

      return {
        ...defaults,
        ...parsed,
        examHistory: mergedExamHistory,
        domainStats: parsed.domainStats || {},
        wrongQuestions: parsed.wrongQuestions || {},
        srsCards: parsed.srsCards || {}
      };
    } catch {
      // corrupted localStorage, reset
    }
    return defaults;
  });

  const [customImages, setCustomImages] = useState({});

  // Load custom images from IndexedDB on startup
  useEffect(() => {
    getAllCustomImages().then(map => {
      if (map && Object.keys(map).length > 0) {
        setCustomImages(map);
      }
    }).catch(err => {
      console.warn('Failed to load custom images:', err);
    });
  }, []);

  useEffect(() => {
    localStorage.setItem('aiApiKey', apiKey);
    localStorage.setItem('groqApiKey', apiKey);
  }, [apiKey]);

  useEffect(() => {
    localStorage.setItem('aiApiEndpoint', apiEndpoint);
  }, [apiEndpoint]);

  useEffect(() => {
    localStorage.setItem('aiApiModel', apiModel);
  }, [apiModel]);

  useEffect(() => {
    localStorage.setItem('cfWorkerUrl', cfWorkerUrl);
  }, [cfWorkerUrl]);

  useEffect(() => {
    localStorage.setItem('artProgress', JSON.stringify(progress));
  }, [progress]);

  const markArtworkViewed = useCallback((id) => {
    setProgress(prev => {
      if ((prev.viewedArtworks || []).includes(id)) return prev;
      return {
        ...prev,
        viewedArtworks: [...(prev.viewedArtworks || []), id]
      };
    });
  }, []);

  const toggleFavorite = useCallback((id) => {
    setProgress(prev => {
      const favs = prev.favorites || [];
      const isFav = favs.includes(id);
      return {
        ...prev,
        favorites: isFav ? favs.filter(item => item !== id) : [...favs, id]
      };
    });
  }, []);

  const addQuizScore = useCallback((scorePercentage) => {
    setProgress(prev => {
      const newScores = [...(prev.quizScores || []), scorePercentage];
      const avg = Math.round(newScores.reduce((a, b) => a + b, 0) / newScores.length);
      return {
        ...prev,
        quizScores: newScores,
        masteryLevel: avg
      };
    });
  }, []);

  const recordQuestionOutcome = useCallback(({ questionId, domain = 'general', isCorrect, selectedOption = null }) => {
    if (!questionId) return;
    setProgress(prev => {
      const prevDomains = { ...(prev.domainStats || {}) };
      const curDom = prevDomains[domain] || { total: 0, correct: 0, wrong: 0, omitted: 0 };
      prevDomains[domain] = {
        ...curDom,
        total: (curDom.total || 0) + 1,
        correct: (curDom.correct || 0) + (isCorrect ? 1 : 0),
        wrong: (curDom.wrong || 0) + (isCorrect ? 0 : 1)
      };

      const prevWrong = { ...(prev.wrongQuestions || {}) };
      const existing = prevWrong[questionId];
      if (!isCorrect) {
        prevWrong[questionId] = {
          id: questionId,
          domain,
          lastWrongAt: Date.now(),
          wrongCount: (existing?.wrongCount || 0) + 1,
          consecutiveCorrect: 0,
          lastSelected: selectedOption,
          status: 'active'
        };
      } else if (existing && existing.status === 'active') {
        const nextConsec = (existing.consecutiveCorrect || 0) + 1;
        prevWrong[questionId] = {
          ...existing,
          consecutiveCorrect: nextConsec,
          lastCorrectAt: Date.now(),
          status: nextConsec >= 2 ? 'resolved' : 'active',
          resolvedAt: nextConsec >= 2 ? Date.now() : existing.resolvedAt
        };
      }

      return {
        ...prev,
        domainStats: prevDomains,
        wrongQuestions: prevWrong
      };
    });
  }, []);

  const recordExamAttempt = useCallback((examRecord, questionOutcomes = []) => {
    if (!examRecord) return;
    setProgress(prev => {
      const nextHistory = [...(prev.examHistory || []), examRecord];
      const newScores = [...(prev.quizScores || []), examRecord.percentage ?? 0];
      const avg = Math.round(newScores.reduce((a, b) => a + b, 0) / newScores.length);

      const nextDomains = { ...(prev.domainStats || {}) };
      if (examRecord.domainStats) {
        Object.entries(examRecord.domainStats).forEach(([dom, stat]) => {
          const cur = nextDomains[dom] || { total: 0, correct: 0, wrong: 0, omitted: 0 };
          nextDomains[dom] = {
            total: (cur.total || 0) + (stat.total || 0),
            correct: (cur.correct || 0) + (stat.correct || 0),
            wrong: (cur.wrong || 0) + (stat.wrong || 0),
            omitted: (cur.omitted || 0) + (stat.omitted || 0)
          };
        });
      }

      const nextWrong = { ...(prev.wrongQuestions || {}) };
      questionOutcomes.forEach(({ questionId, domain = 'general', isCorrect, omitted, selectedOption }) => {
        if (!questionId || omitted) return;
        const existing = nextWrong[questionId];
        if (!isCorrect) {
          nextWrong[questionId] = {
            id: questionId,
            domain,
            lastWrongAt: Date.now(),
            wrongCount: (existing?.wrongCount || 0) + 1,
            consecutiveCorrect: 0,
            lastSelected: selectedOption,
            status: 'active'
          };
        } else if (existing && existing.status === 'active') {
          const nextConsec = (existing.consecutiveCorrect || 0) + 1;
          nextWrong[questionId] = {
            ...existing,
            consecutiveCorrect: nextConsec,
            lastCorrectAt: Date.now(),
            status: nextConsec >= 2 ? 'resolved' : 'active',
            resolvedAt: nextConsec >= 2 ? Date.now() : existing.resolvedAt
          };
        }
      });

      return {
        ...prev,
        examHistory: nextHistory,
        quizScores: newScores,
        masteryLevel: avg,
        domainStats: nextDomains,
        wrongQuestions: nextWrong
      };
    });
  }, []);

  const clearWrongQuestion = useCallback((questionId) => {
    setProgress(prev => {
      const nextWrong = { ...(prev.wrongQuestions || {}) };
      delete nextWrong[questionId];
      return { ...prev, wrongQuestions: nextWrong };
    });
  }, []);

  const updateFlashcardSrs = useCallback((cardId, outcome) => {
    if (!cardId) return;
    const LEITNER_INTERVALS_MS = [0, 0, 1 * 86400000, 3 * 86400000, 7 * 86400000, 21 * 86400000];
    setProgress(prev => {
      const prevSrs = { ...(prev.srsCards || {}) };
      const existing = prevSrs[cardId] || { box: 1, reviews: 0 };
      let nextBox = existing.box || 1;
      let status = existing.status || 'learning';

      if (outcome === 'mastered' || outcome === 'good' || outcome === 'easy') {
        nextBox = outcome === 'easy' ? Math.min(5, nextBox + 2) : Math.min(5, nextBox + 1);
        status = 'mastered';
      } else if (outcome === 'review' || outcome === 'again') {
        nextBox = 1;
        status = 'review';
      } else if (outcome === 'hard') {
        nextBox = Math.max(1, nextBox);
        status = 'review';
      } else if (outcome === 'reset') {
        delete prevSrs[cardId];
        return { ...prev, srsCards: prevSrs };
      }

      const now = Date.now();
      prevSrs[cardId] = {
        id: cardId,
        box: nextBox,
        status,
        reviews: (existing.reviews || 0) + 1,
        lastReviewedAt: now,
        nextReviewAt: now + (LEITNER_INTERVALS_MS[nextBox] || 0)
      };

      return {
        ...prev,
        srsCards: prevSrs
      };
    });
  }, []);

  const resetProgress = useCallback(() => {
    const fresh = {
      viewedArtworks: [],
      favorites: [],
      quizScores: [],
      masteryLevel: 0,
      examHistory: [],
      domainStats: {},
      wrongQuestions: {},
      srsCards: {}
    };
    setProgress(fresh);
    try {
      localStorage.setItem('artProgress', JSON.stringify(fresh));
      localStorage.removeItem('progress');
    } catch {}
  }, []);

  // Custom image handlers
  const setCustomImage = useCallback(async (id, dataUrl, meta = {}) => {
    const record = await saveCustomImage(id, dataUrl, meta);
    const cleanId = id.replace(/^(artwork|artist):/, '');
    const fullId = meta.targetType ? `${meta.targetType}:${cleanId}` : id;

    setCustomImages(prev => ({
      ...prev,
      [id]: record,
      [cleanId]: record,
      [fullId]: record
    }));
    return record;
  }, []);

  const removeCustomImage = useCallback(async (id) => {
    const cleanId = id.replace(/^(artwork|artist):/, '');
    await deleteCustomImage(id);
    await deleteCustomImage(`artwork:${cleanId}`);
    await deleteCustomImage(`artist:${cleanId}`);
    await deleteCustomImage(cleanId);
    
    setCustomImages(prev => {
      const next = { ...prev };
      delete next[id];
      delete next[cleanId];
      delete next[`artwork:${cleanId}`];
      delete next[`artist:${cleanId}`];
      return next;
    });
  }, []);

  const clearAllOverrides = useCallback(async () => {
    await clearAllCustomImages();
    setCustomImages({});
  }, []);

  // Fast helper to resolve an image URL with custom override priority
  const resolveArtworkUrl = useCallback((artworkId, defaultUrl) => {
    if (!artworkId) return defaultUrl;
    const custom = customImages[`artwork:${artworkId}`] || customImages[artworkId];
    return custom?.dataUrl || defaultUrl;
  }, [customImages]);

  const resolveArtistAvatar = useCallback((artistId, defaultUrl) => {
    if (!artistId) return defaultUrl;
    const custom = customImages[`artist:${artistId}`] || customImages[artistId];
    return custom?.dataUrl || defaultUrl;
  }, [customImages]);

  // Global AI Floating Assistant & Chat Memory state
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [aiContextData, setAiContextData] = useState(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState('');
  const [chatHistory, setChatHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('ai_chat_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ai_chat_history', JSON.stringify(chatHistory));
    } catch (e) {
      console.warn('Failed to persist chat history:', e);
    }
  }, [chatHistory]);

  const clearChatHistory = useCallback(() => {
    setChatHistory([]);
    try {
      localStorage.removeItem('ai_chat_history');
    } catch {}
  }, []);

  const openAiAssistant = useCallback((contextInfo = null, initialPrompt = '') => {
    if (contextInfo) {
      setAiContextData(contextInfo);
    }
    if (initialPrompt && typeof initialPrompt === 'string') {
      setPendingAiPrompt(initialPrompt);
    }
    setIsAiOpen(true);
  }, []);

  const contextValue = useMemo(() => ({
    apiKey,
    setApiKey,
    apiEndpoint,
    setApiEndpoint,
    apiModel,
    setApiModel,
    cfWorkerUrl,
    setCfWorkerUrl,
    language,
    setLanguage,
    archedTrack,
    setArchedTrack,
    formatArtworkTitle,
    getArtworkTitleParts,
    theme,
    setTheme,
    isDark,
    toggleTheme,
    t,
    l,
    lArray,
    LANGUAGES,
    progress,
    markArtworkViewed,
    toggleFavorite,
    addQuizScore,
    recordQuestionOutcome,
    recordExamAttempt,
    clearWrongQuestion,
    updateFlashcardSrs,
    resetProgress,
    customImages,
    setCustomImage,
    removeCustomImage,
    clearAllOverrides,
    resolveArtworkUrl,
    resolveArtistAvatar,
    isAiOpen,
    setIsAiOpen,
    aiContextData,
    setAiContextData,
    pendingAiPrompt,
    setPendingAiPrompt,
    chatHistory,
    setChatHistory,
    clearChatHistory,
    openAiAssistant
  }), [
    apiKey,
    apiEndpoint,
    apiModel,
    cfWorkerUrl,
    language,
    setLanguage,
    archedTrack,
    setArchedTrack,
    formatArtworkTitle,
    getArtworkTitleParts,
    theme,
    setTheme,
    isDark,
    toggleTheme,
    t,
    l,
    lArray,
    progress,
    markArtworkViewed,
    toggleFavorite,
    addQuizScore,
    recordQuestionOutcome,
    recordExamAttempt,
    clearWrongQuestion,
    updateFlashcardSrs,
    resetProgress,
    customImages,
    setCustomImage,
    removeCustomImage,
    clearAllOverrides,
    resolveArtworkUrl,
    resolveArtistAvatar,
    isAiOpen,
    aiContextData,
    pendingAiPrompt,
    chatHistory,
    clearChatHistory,
    openAiAssistant
  ]);

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};
