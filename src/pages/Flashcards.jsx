import React, { useState, useEffect, useContext, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { artData } from '../data/artData';
import { questionBankService } from '../services/questionBankService';
import { AppContext } from '../context/appContextValue';
import { ArtworkImage } from '../components/ArtworkImage';
import { getAssetUrl } from '../utils/assetUrl';
import {
  ArrowLeft,
  ArrowRight,
  Shuffle,
  Layers,
  Palette,
  Landmark,
  Sparkles,
  Check,
  BookmarkCheck,
  BookmarkPlus,
  Clock
} from 'lucide-react';

const EASE = [0.23, 1, 0.32, 1];

export default function Flashcards() {
  const { language, progress, updateFlashcardSrs, formatArtworkTitle } = useContext(AppContext) || {};
  const isZh = !language || language.startsWith('zh');

  const [activeDeckType, setActiveDeckType] = useState('arched'); // 'arched' | 'artworks'
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [srsFilter, setSrsFilter] = useState('all'); // 'all' | 'due' | 'review'
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [touchStartX, setTouchStartX] = useState(null);
  const [touchCurrentX, setTouchCurrentX] = useState(null);
  const [touchStartY, setTouchStartY] = useState(null);
  const [touchCurrentY, setTouchCurrentY] = useState(null);
  const [swipeDirection, setSwipeDirection] = useState(1);
  const [failedImageKey, setFailedImageKey] = useState(null);
  const shouldReduceMotion = useReducedMotion();
  const [canHover, setCanHover] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches)
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(hover: hover) and (pointer: fine)');
    setCanHover(mql.matches);
    const onChange = (e) => setCanHover(e.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);

  const srsCards = useMemo(() => progress?.srsCards || {}, [progress?.srsCards]);

  // Persistent sets derived from AppContext Leitner SRS state
  const masteredCards = useMemo(() => {
    const s = new Set();
    Object.entries(srsCards).forEach(([id, meta]) => {
      if (meta?.status === 'mastered') s.add(id);
    });
    return s;
  }, [srsCards]);

  const reviewCards = useMemo(() => {
    const s = new Set();
    Object.entries(srsCards).forEach(([id, meta]) => {
      if (meta?.status === 'review') s.add(id);
    });
    return s;
  }, [srsCards]);

  // ARCHED question cards conversion
  const getArchedCards = useCallback((category) => {
    let raw = [];
    if (category === 'all') {
      raw = questionBankService.getAllQuestions();
    } else {
      raw = questionBankService.getQuestionsByDomain(category);
    }

    return raw.map(q => ({
      id: q.id,
      cardType: 'arched',
      domain: q.domain,
      subCategory: q.subCategory,
      era: q.era,
      frontZh: q.questionZh,
      frontEn: q.questionEn,
      backZh: `${q.optionsZh[q.correctAnswer]}\n\n${q.explanationZh}`,
      backEn: `${q.optionsEn[q.correctAnswer]}\n\n${q.explanationEn}`,
      correctOptionZh: q.optionsZh[q.correctAnswer],
      correctOptionEn: q.optionsEn[q.correctAnswer],
      explanationZh: q.explanationZh,
      explanationEn: q.explanationEn,
      image: q.image,
      fallbackImage: q.fallbackImage,
      tags: q.tags || [],
      difficulty: q.difficulty || 2
    }));
  }, []);

  // Legacy artwork visual cards (respects ARCHED EN/IT Track + UI language translation)
  const getArtworkCards = useCallback((category) => {
    let pool = artData;
    if (category !== 'all') pool = artData.filter(m => m.category === category);
    return pool.flatMap(m =>
      m.artists.flatMap(a =>
        a.artworks.map(w => {
          const resolvedTitle = formatArtworkTitle ? formatArtworkTitle(w) : w.title;
          return {
            id: w.id,
            cardType: 'artwork',
            title: resolvedTitle,
            artistName: a.name,
            artistEnglish: a.englishName,
            movementName: m.name,
            category: m.category,
            date: w.date,
            location: w.location,
            notes: w.notes,
            knowledgePoints: w.knowledgePoints || [],
            frontZh: `请识别这件${m.category === 'architecture' ? '经典建筑地标' : '艺术名作'}的作者与流派背景`,
            frontEn: `Identify the artist/architect and movement of this ${m.category === 'architecture' ? 'landmark' : 'artwork'}`,
            backZh: `${resolvedTitle} (${a.name} / ${a.englishName}, ${w.date})\n流派：${m.name}\n${w.notes || ''}`,
            backEn: `${resolvedTitle} (${a.englishName}, ${w.date})\nMovement: ${m.englishName}\n${w.notes || ''}`,
            correctOptionZh: `${resolvedTitle} · ${a.name}`,
            correctOptionEn: `${resolvedTitle} · ${a.englishName}`,
            artworkId: w.id
          };
        })
      )
    );
  }, [formatArtworkTitle]);

  const baseCards = useMemo(() => {
    return activeDeckType === 'arched' ? getArchedCards(selectedCategory) : getArtworkCards(selectedCategory);
  }, [activeDeckType, selectedCategory, getArchedCards, getArtworkCards]);

  const cards = useMemo(() => {
    const now = Date.now();
    let list = baseCards;
    if (srsFilter === 'due') {
      list = baseCards.filter(c => {
        const meta = srsCards[c.id];
        if (!meta) return true; // unseen cards are due
        return !meta.nextReviewAt || meta.nextReviewAt <= now;
      });
    } else if (srsFilter === 'review') {
      list = baseCards.filter(c => srsCards[c.id]?.status === 'review');
    }
    if (shuffleSeed > 0) {
      return [...list].sort(() => Math.random() - 0.5);
    }
    return list;
  }, [baseCards, srsFilter, srsCards, shuffleSeed]);

  const dueCount = useMemo(() => {
    const now = Date.now();
    return baseCards.filter(c => {
      const meta = srsCards[c.id];
      return !meta || !meta.nextReviewAt || meta.nextReviewAt <= now;
    }).length;
  }, [baseCards, srsCards]);

  // Clamp index if filtering changes length
  useEffect(() => {
    if (cards.length > 0 && currentIndex >= cards.length) {
      setCurrentIndex(0);
      setIsFlipped(false);
      setFailedImageKey(null);
    }
  }, [cards.length, currentIndex]);

  const CATEGORIES = activeDeckType === 'arched'
    ? [
        { key: 'all', label: isZh ? '全部考点 (320)' : 'All Syllabus' },
        { key: 'chronology', label: isZh ? '年代序列' : 'Chronology' },
        { key: 'visual_id', label: isZh ? '图像识别' : 'Visual ID' },
        { key: 'avant_garde', label: isZh ? '20世纪先锋' : 'Avant-Garde' },
        { key: 'artist_movement', label: isZh ? '流派归属' : 'Movements' },
        { key: 'renaissance_classical', label: isZh ? '文艺复兴与古典' : 'Classical' },
      ]
    : [
        { key: 'all', label: isZh ? '全部作品' : 'All Works' },
        { key: 'art', label: isZh ? '艺术名作' : 'Art Movements', icon: Palette },
        { key: 'architecture', label: isZh ? '经典建筑' : 'Architecture', icon: Landmark },
      ];

  const handleDeckTypeChange = (type) => {
    setActiveDeckType(type);
    setSelectedCategory('all');
    setCurrentIndex(0);
    setIsFlipped(false);
    setFailedImageKey(null);
  };

  const handleCategoryChange = (cat) => {
    setSelectedCategory(cat);
    setCurrentIndex(0);
    setIsFlipped(false);
    setFailedImageKey(null);
  };

  const handleNext = useCallback(() => {
    if (cards.length === 0) return;
    setSwipeDirection(1);
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % cards.length);
  }, [cards.length]);

  const handlePrev = useCallback(() => {
    if (cards.length === 0) return;
    setSwipeDirection(-1);
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
  }, [cards.length]);

  const handleShuffle = () => {
    if (cards.length === 0) return;
    setIsFlipped(false);
    setShuffleSeed(s => s + 1);
    setCurrentIndex(0);
    setFailedImageKey(null);
  };

  // Persistent Leitner Spaced Repetition Mastery Tracking
  const toggleMastered = (cardId) => {
    if (!updateFlashcardSrs) return;
    if (masteredCards.has(cardId)) {
      updateFlashcardSrs(cardId, 'reset');
    } else {
      updateFlashcardSrs(cardId, 'mastered');
    }
  };

  const toggleReview = (cardId) => {
    if (!updateFlashcardSrs) return;
    if (reviewCards.has(cardId)) {
      updateFlashcardSrs(cardId, 'reset');
    } else {
      updateFlashcardSrs(cardId, 'review');
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped(f => !f);
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNext, handlePrev]);

  // Touch Swipe Handlers for Mobile & Tablet Responsiveness
  const handleTouchStart = (e) => {
    if (!e.touches || e.touches.length === 0) return;
    const clientX = e.touches[0].clientX;
    const clientY = e.touches[0].clientY;
    setTouchStartX(clientX);
    setTouchCurrentX(clientX);
    setTouchStartY(clientY);
    setTouchCurrentY(clientY);
  };

  const handleTouchMove = (e) => {
    if (touchStartX === null || !e.touches || e.touches.length === 0) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    setTouchCurrentX(currentX);
    setTouchCurrentY(currentY);
  };

  const handleTouchEnd = () => {
    if (touchStartX === null || touchCurrentX === null) {
      setTouchStartX(null);
      setTouchCurrentX(null);
      setTouchStartY(null);
      setTouchCurrentY(null);
      return;
    }
    const deltaX = touchCurrentX - touchStartX;
    const deltaY = (touchCurrentY !== null && touchStartY !== null) ? (touchCurrentY - touchStartY) : 0;
    const SWIPE_THRESHOLD = 50;

    // Only trigger horizontal card navigation if horizontal displacement clearly exceeds vertical scrolling
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > SWIPE_THRESHOLD) {
      if (deltaX > SWIPE_THRESHOLD) {
        // Swiped right -> go to previous card
        handlePrev();
      } else if (deltaX < -SWIPE_THRESHOLD) {
        // Swiped left -> go to next card
        handleNext();
      }
    }
    setTouchStartX(null);
    setTouchCurrentX(null);
    setTouchStartY(null);
    setTouchCurrentY(null);
  };

  const currentCard = cards.length > 0 ? cards[currentIndex] : null;
  const primaryCardImageUrl = currentCard && !currentCard.artworkId
    ? getAssetUrl(currentCard.image || currentCard.fallbackImage || '')
    : '';
  const fallbackCardImageUrl = currentCard && !currentCard.artworkId
    ? getAssetUrl(currentCard.fallbackImage || '')
    : '';
  const cardImageKey = currentCard ? `${currentCard.id}:${primaryCardImageUrl}` : '';
  const showCardImage = Boolean(primaryCardImageUrl) && failedImageKey !== cardImageKey;
  const isCurrentMastered = currentCard && masteredCards.has(currentCard.id);
  const isCurrentReview = currentCard && reviewCards.has(currentCard.id);
  const currentSrsMeta = currentCard ? srsCards[currentCard.id] : null;
  const rawTouchDeltaX = (touchStartX !== null && touchCurrentX !== null) ? (touchCurrentX - touchStartX) : 0;
  const rawTouchDeltaY = (touchStartY !== null && touchCurrentY !== null) ? (touchCurrentY - touchStartY) : 0;
  const isSwipingHorizontally = Math.abs(rawTouchDeltaX) > Math.abs(rawTouchDeltaY) && Math.abs(rawTouchDeltaX) > 10;
  const liveSwipeX = (!shouldReduceMotion && isSwipingHorizontally)
    ? Math.max(-72, Math.min(72, rawTouchDeltaX * 0.45))
    : 0;
  const liveSwipeRotate = liveSwipeX * 0.06;

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE }}
        className="container"
        style={{ maxWidth: '840px' }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '1.8rem' }}>
          <div className="chip chip-terracotta" style={{ marginBottom: '0.65rem' }}>
            <Layers size={11} /> {isZh ? '3D 间隔记忆抽认卡 (SRS)' : '3D Spaced Repetition Flashcards'}
          </div>
          <h1 style={{ marginBottom: '0.85rem', fontSize: '2rem' }}>
            {isZh ? '大纲核心记忆卡片库' : 'Knowledge Flashcards'}
          </h1>

          {/* Mode Selector (ARCHED Syllabus vs Artwork Gallery) */}
          <div style={{ display: 'inline-flex', padding: '4px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-pill)', border: '1px solid var(--border-hairline)', marginBottom: '1.1rem' }}>
            <button
              type="button"
              className={`btn ${activeDeckType === 'arched' ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: 'var(--radius-pill)', padding: '5px 16px', fontSize: '0.82rem', border: 'none' }}
              onClick={() => handleDeckTypeChange('arched')}
            >
              <Sparkles size={13} /> {isZh ? 'ARCHED 考纲考点卡 (320)' : 'ARCHED Syllabus Cards'}
            </button>
            <button
              type="button"
              className={`btn ${activeDeckType === 'artworks' ? 'btn-primary' : 'btn-outline'}`}
              style={{ borderRadius: 'var(--radius-pill)', padding: '5px 16px', fontSize: '0.82rem', border: 'none' }}
              onClick={() => handleDeckTypeChange('artworks')}
            >
              <Palette size={13} /> {isZh ? '名作视觉图集卡' : 'Artwork Visual Cards'}
            </button>
          </div>

          {/* Domain / Category Tabs */}
          <div
            className="tab-bar"
            style={{
              borderRadius: 'var(--radius-pill)',
              padding: '4px',
              display: 'flex',
              overflowX: 'auto',
              whiteSpace: 'nowrap'
            }}
          >
            {CATEGORIES.map(cat => {
              const Icon = cat.icon;
              const isActive = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  className={`tab-item ${isActive ? 'active' : ''}`}
                  style={{ borderRadius: 'var(--radius-pill)', padding: '6px 14px', flexShrink: 0 }}
                  onClick={() => handleCategoryChange(cat.key)}
                >
                  {isActive && (
                    <motion.div
                      layoutId="flashcard-tab-indicator"
                      className="tab-indicator"
                      style={{ borderRadius: 'var(--radius-pill)' }}
                      transition={shouldReduceMotion ? { duration: 0.15 } : { type: 'spring', bounce: 0, duration: 0.24 }}
                    />
                  )}
                  <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    {Icon && <Icon size={12} />}
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Spaced Repetition Filter & Progress Strip */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '640px', margin: '0 auto 1rem auto', padding: '0 0.25rem', fontSize: '0.8rem', color: 'var(--text-secondary)', flexWrap: 'wrap', gap: '0.65rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: isZh ? `全部 (${baseCards.length})` : `All (${baseCards.length})` },
              { id: 'due', label: isZh ? `到期复习 (${dueCount})` : `Due (${dueCount})` },
              { id: 'review', label: isZh ? `待加强 (${reviewCards.size})` : `Review (${reviewCards.size})` }
            ].map(f => (
              <button
                key={f.id}
                type="button"
                className={`btn ${srsFilter === f.id ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => {
                  setSrsFilter(f.id);
                  setCurrentIndex(0);
                  setIsFlipped(false);
                  setFailedImageKey(null);
                }}
                style={{ borderRadius: 'var(--radius-pill)', padding: '3px 10px', fontSize: '0.74rem' }}
              >
                {f.id === 'due' && <Clock size={11} />}
                {f.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <span>
              <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                {cards.length > 0 ? currentIndex + 1 : 0}
              </strong> / {cards.length}
            </span>
            <span style={{ color: 'var(--accent-sage)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <BookmarkCheck size={13} /> <strong>{masteredCards.size}</strong>
            </span>
            <span style={{ color: 'var(--accent-ochre)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <BookmarkPlus size={13} /> <strong>{reviewCards.size}</strong>
            </span>
          </div>
        </div>

        {cards.length > 0 && currentCard ? (
          <div>
            {/* 3D Flip Card Container with Touch Gestures */}
            <div
              style={{
                margin: '0 auto',
                maxWidth: '640px',
                height: '460px',
                cursor: 'pointer',
                touchAction: 'pan-y'
              }}
              onClick={() => setIsFlipped(!isFlipped)}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={currentCard.id}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: swipeDirection * 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: swipeDirection * -18 }}
                  transition={{ duration: 0.16, ease: EASE }}
                  style={{ width: '100%', height: '100%' }}
                >
                  <div
                    style={{
                      perspective: '1200px',
                      width: '100%',
                      height: '100%',
                      transform: liveSwipeX ? `translate3d(${liveSwipeX}px, 0, 0) rotate(${liveSwipeRotate}deg)` : 'translate3d(0, 0, 0)',
                      transition: touchStartX !== null ? 'none' : 'transform 180ms var(--ease-out)'
                    }}
                  >
                    <motion.div
                      animate={{ rotateY: isFlipped ? 180 : 0 }}
                      transition={shouldReduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 260, damping: 26, bounce: 0 }}
                      style={{
                        width: '100%',
                        height: '100%',
                        position: 'relative',
                        transformStyle: 'preserve-3d'
                      }}
                    >
                      {/* Front Face */}
                      <div
                        className="card"
                        style={{
                          position: 'absolute',
                          width: '100%',
                          height: '100%',
                          backfaceVisibility: 'hidden',
                          WebkitBackfaceVisibility: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          padding: '2rem',
                          boxShadow: 'var(--shadow-card-hover)',
                          border: '1px solid var(--border-hairline)',
                          backgroundColor: 'var(--bg-surface)'
                        }}
                      >
                        <motion.div
                          aria-hidden="true"
                          animate={{ opacity: isFlipped && !shouldReduceMotion ? 0.55 : 0.04 }}
                          transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.24, ease: EASE }}
                          style={{
                            position: 'absolute',
                            inset: 0,
                            borderRadius: 'inherit',
                            pointerEvents: 'none',
                            zIndex: 3,
                            background: 'linear-gradient(120deg, transparent 15%, rgba(255, 255, 255, 0.16) 48%, rgba(224, 242, 254, 0.14) 54%, transparent 85%)'
                          }}
                        />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <span className="chip chip-blue">
                        {currentCard.domain || currentCard.category || 'Core Question'}
                      </span>
                      {currentCard.subCategory && (
                        <span className="chip chip-neutral" style={{ fontSize: '0.72rem' }}>
                          {currentCard.subCategory}
                        </span>
                      )}
                      {currentSrsMeta?.box && (
                        <span className="chip chip-ochre" style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)' }}>
                          Box {currentSrsMeta.box}/5
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      #{currentIndex + 1}
                    </span>
                  </div>

                  {/* Image Stimulus on Front (if available) */}
                  {(currentCard.artworkId || showCardImage) ? (
                    <div
                      style={{
                        height: '210px',
                        borderRadius: 'var(--radius-sm)',
                        overflow: 'hidden',
                        backgroundColor: 'var(--bg-subtle)',
                        margin: '0.65rem 0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '6px',
                        border: '1px solid var(--border-hairline)'
                      }}
                    >
                      {currentCard.artworkId ? (
                        <ArtworkImage
                          artworkId={currentCard.artworkId}
                          alt="Identify this work"
                          fit="contain"
                          className="w-full h-full"
                        />
                      ) : (
                        <img
                          key={cardImageKey}
                          src={primaryCardImageUrl}
                          alt="Visual question card"
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          onLoad={(e) => {
                            delete e.currentTarget.dataset.fallbackTried;
                          }}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (!img.dataset.fallbackTried && fallbackCardImageUrl && fallbackCardImageUrl !== primaryCardImageUrl) {
                              img.dataset.fallbackTried = '1';
                              img.src = fallbackCardImageUrl;
                              return;
                            }
                            setFailedImageKey(cardImageKey);
                          }}
                        />
                      )}
                    </div>
                  ) : null}

                  {/* Front Prompt Text */}
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', margin: '0.5rem 0' }}>
                    <h2 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-serif)', color: 'var(--text-primary)', lineHeight: '1.6', margin: 0 }}>
                      {isZh ? currentCard.frontZh : (currentCard.frontEn || currentCard.frontZh)}
                    </h2>
                    {(currentCard.frontEn && isZh) && (
                      <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.45rem', fontStyle: 'italic', margin: '0.4rem 0 0 0' }}>
                        {currentCard.frontEn}
                      </p>
                    )}
                  </div>
                </div>

                {/* Back Face */}
                <div
                  className="card"
                  style={{
                    position: 'absolute',
                    width: '100%',
                    height: '100%',
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '2rem',
                    boxShadow: 'var(--shadow-card-hover)',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    overflowY: 'auto'
                  }}
                >
                  <motion.div
                    aria-hidden="true"
                    animate={{ opacity: isFlipped || shouldReduceMotion ? 0.06 : 0.6 }}
                    transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.32, ease: EASE }}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 'inherit',
                      pointerEvents: 'none',
                      zIndex: 3,
                      background: 'linear-gradient(125deg, rgba(255, 255, 255, 0.14) 0%, rgba(224, 242, 254, 0.1) 38%, transparent 72%)'
                    }}
                  />
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                      <span className="chip chip-green">
                        <Check size={11} /> {isZh ? '正确答案 / Answer' : 'Correct Answer'}
                      </span>
                      {currentCard.era && (
                        <span className="chip chip-ochre">{currentCard.era}</span>
                      )}
                    </div>

                    {/* Answer Highlight */}
                    <div style={{ backgroundColor: 'var(--accent-sage-subtle)', border: '1px solid var(--accent-sage-border)', padding: '1rem 1.25rem', borderRadius: 'var(--radius-sm)', marginBottom: '1.1rem' }}>
                      <div style={{ fontSize: '1.18rem', fontWeight: 650, color: 'var(--accent-sage)', lineHeight: '1.45' }}>
                        {isZh
                          ? (currentCard.correctOptionZh || currentCard.title || currentCard.backZh)
                          : (currentCard.correctOptionEn || currentCard.title || currentCard.backEn)}
                      </div>
                      {(currentCard.correctOptionEn && isZh) && (
                        <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                          {currentCard.correctOptionEn}
                        </div>
                      )}
                    </div>

                    {/* Academic Explanation */}
                    <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '1rem 1.25rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-hairline)' }}>
                      <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--accent-blue)', fontWeight: 650, marginBottom: '0.35rem' }}>
                        {isZh ? '深度考点与学术解析：' : 'Syllabus Explanation & Context:'}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: '1.65', color: 'var(--text-primary)', whiteSpace: 'pre-line' }}>
                        {isZh
                          ? (currentCard.explanationZh || currentCard.notes || currentCard.backZh)
                          : (currentCard.explanationEn || currentCard.notes || currentCard.backEn)}
                      </p>
                    </div>
                  </div>
                </div>
                    </motion.div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Navigation & Spaced Repetition Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', maxWidth: '640px', margin: '1.8rem auto 0 auto', flexWrap: 'wrap', gap: '0.75rem' }}>
              {/* Mastery Action Buttons */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className={`btn ${isCurrentReview ? 'btn-primary' : 'btn-outline'}`}
                  onClick={(e) => { e.stopPropagation(); toggleReview(currentCard.id); }}
                  style={{
                    borderRadius: 'var(--radius-pill)',
                    padding: '0.45rem 1rem',
                    fontSize: '0.82rem',
                    backgroundColor: isCurrentReview ? 'var(--accent-ochre)' : undefined,
                    borderColor: 'var(--accent-ochre)'
                  }}
                >
                  <BookmarkPlus size={13} /> {isCurrentReview ? (isZh ? '已加入复习' : 'In Review') : (isZh ? '需复习' : 'Need Review')}
                </button>
                <button
                  type="button"
                  className={`btn ${isCurrentMastered ? 'btn-primary' : 'btn-outline'}`}
                  onClick={(e) => { e.stopPropagation(); toggleMastered(currentCard.id); }}
                  style={{
                    borderRadius: 'var(--radius-pill)',
                    padding: '0.45rem 1rem',
                    fontSize: '0.82rem',
                    backgroundColor: isCurrentMastered ? 'var(--accent-sage)' : undefined,
                    borderColor: 'var(--accent-sage)'
                  }}
                >
                  <BookmarkCheck size={13} /> {isCurrentMastered ? (isZh ? '已完全掌握' : 'Mastered!') : (isZh ? '标为掌握' : 'Mark Mastered')}
                </button>
              </div>

              {/* Deck Navigation Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <motion.button
                  className="btn btn-outline"
                  onClick={handlePrev}
                  whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.16, ease: EASE } } : undefined}
                  whileTap={!shouldReduceMotion ? { scale: 0.98 } : undefined}
                  style={{ borderRadius: 'var(--radius-pill)', padding: '0.45rem 0.9rem' }}
                >
                  <ArrowLeft size={14} /> {isZh ? '上一张' : 'Prev'}
                </motion.button>
                <motion.button
                  className="btn btn-outline"
                  onClick={handleShuffle}
                  whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.16, ease: EASE } } : undefined}
                  whileTap={!shouldReduceMotion ? { scale: 0.98 } : undefined}
                  style={{ borderRadius: 'var(--radius-pill)', padding: '0.45rem 0.9rem' }}
                  aria-label="Shuffle deck"
                >
                  <Shuffle size={14} />
                </motion.button>
                <motion.button
                  className="btn btn-primary"
                  onClick={handleNext}
                  whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.16, ease: EASE } } : undefined}
                  whileTap={!shouldReduceMotion ? { scale: 0.98 } : undefined}
                  style={{ borderRadius: 'var(--radius-pill)', padding: '0.45rem 1rem' }}
                >
                  <span>{isZh ? '下一张' : 'Next'}</span>
                  <ArrowRight size={14} />
                </motion.button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '4rem 0', color: 'var(--text-secondary)' }}>
            {isZh ? '未检索到符合条件的卡片' : 'No flashcards found for selected criteria'}
          </div>
        )}
      </motion.div>
  );
}
