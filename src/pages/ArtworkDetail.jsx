import React, { useContext, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { artData } from '../data/artData';
import { AppContext } from '../context/appContextValue';
import { generateArtworkDeepDive } from '../services/aiService';
import { ArtworkImage } from '../components/ArtworkImage';
import ImageUploadModal from '../components/ImageUploadModal';
import { ChevronRight, Heart, Sparkles, Bot, Loader2, AlertCircle, Calendar, Palette, CheckCircle2, Maximize2, X, Landmark, Camera, ExternalLink, MessageSquareText } from 'lucide-react';

const EASE_OUT = [0.23, 1, 0.32, 1];

export default function ArtworkDetail() {
  const { movementId, artistId, id } = useParams();
  const { markArtworkViewed, progress, toggleFavorite, customImages, t, l, lArray, openAiAssistant, getArtworkTitleParts } = useContext(AppContext) || {};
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

  const [isZoomed, setIsZoomed] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const movement = artData.find(m => m.id === movementId);
  const artist = movement?.artists.find(a => a.id === artistId);
  const artwork = artist?.artworks.find(a => a.id === id);

  const isFav = (progress?.favorites || []).includes(artwork?.id);
  const isArch = movement?.category === 'architecture';
  const isCustomized = Boolean(customImages?.[`artwork:${artwork?.id}`] || customImages?.[artwork?.id]);
  const titleParts = artwork && getArtworkTitleParts
    ? getArtworkTitleParts(artwork)
    : { primary: artwork?.title || '', translation: null, full: artwork?.title || '', hasTranslation: false };
  const formattedTitle = titleParts.full || artwork?.title || '';

  useEffect(() => {
    if (artwork && markArtworkViewed) markArtworkViewed(artwork.id);
  }, [artwork, markArtworkViewed]);

  useEffect(() => {
    if (!isZoomed) return;
    const handleKeyDown = (e) => { if (e.key === 'Escape') setIsZoomed(false); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isZoomed]);

  if (!artwork || !artist || !movement) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: '6rem 0' }}>
        <h2 style={{ fontFamily: 'var(--font-serif)', marginBottom: '1rem' }}>{t ? t('artwork.notFound', '未找到该作品信息') : 'Work not found'}</h2>
        <Link to="/" className="btn btn-primary">{t ? t('artwork.backOverview', '返回总览') : 'Back to Overview'}</Link>
      </div>
    );
  }

  const handleAiAnalysis = async () => {
    setAiLoading(true);
    setAiError('');
    try {
      const res = await generateArtworkDeepDive(
        formattedTitle,
        artist.englishName || artist.name,
        movement.englishName,
        lArray ? lArray(artwork, 'knowledgePoints', 'artworks') : artwork.knowledgePoints
      );
      setAiAnalysis(res);
    } catch (err) {
      setAiError(err.message || (t ? t('artwork.aiNeedKey', '请在设置中配置 API Key 以启用 AI 对话') : 'AI analysis failed. Please configure API Key in Settings.'));
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        className="container"
      >
        {/* Breadcrumb */}
        <div className="breadcrumb">
          <Link to="/">{t ? t('movement.backOverview', 'Overview') : 'Overview'}</Link>
          <ChevronRight size={12} />
          <Link to={`/movement/${movement.id}`}>{movement.englishName}</Link>
          <ChevronRight size={12} />
          <Link to={`/artist/${movement.id}/${artist.id}`}>{artist.englishName || artist.name}</Link>
          <ChevronRight size={12} />
          <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{formattedTitle}</span>
        </div>

        {/* Header Card */}
        <motion.div
          className={`card-editorial ${isArch ? 'card-highlight-sage' : 'card-highlight-blue'}`}
          style={{ marginBottom: '2rem' }}
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.04, ease: EASE_OUT }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.1rem' }}>
            <div>
              <div style={{ display: 'flex', gap: '7px', flexWrap: 'wrap', marginBottom: '0.6rem', alignItems: 'center' }}>
                <span className={isArch ? 'chip chip-green' : 'chip chip-blue'} style={{ gap: '4px' }}>
                  {isArch ? <Landmark size={11} /> : <Palette size={11} />}
                  {movement.englishName}
                </span>
                <span className="chip chip-ochre">
                  <Calendar size={11} /> {artwork.date}
                </span>
                {isCustomized && (
                  <span className="chip chip-blue" style={{ fontSize: '0.72rem' }}>
                    {t ? t('artwork.customizedImage', '已自定义图片') : '已自定义图片'}
                  </span>
                )}
              </div>

              <h1 style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.5rem)', margin: '0 0 0.3rem 0' }}>
                {titleParts.primary}
                {titleParts.hasTranslation && (
                  <span style={{ fontSize: '0.62em', fontWeight: 400, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)', marginLeft: '0.5rem' }}>
                    ({titleParts.translation})
                  </span>
                )}
              </h1>

              <div style={{ fontSize: '1rem', color: 'var(--text-secondary)' }}>
                {artist.englishName || artist.name}{' '}
                <span style={{ color: 'var(--text-tertiary)' }}>({artist.name})</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <motion.button
                className="btn btn-outline"
                onClick={() => setShowUploadModal(true)}
                whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.15, ease: EASE_OUT } } : undefined}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.975, transition: { duration: 0.12, ease: EASE_OUT } }}
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem', borderRadius: 'var(--radius-pill)' }}
              >
                <Camera size={13} />
                <span>{t ? t('artwork.replaceImage', '更换图片') : '更换图片'}</span>
              </motion.button>

              <motion.button
                className="btn btn-outline"
                onClick={() => toggleFavorite && toggleFavorite(artwork.id)}
                whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.15, ease: EASE_OUT } } : undefined}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.975, transition: { duration: 0.12, ease: EASE_OUT } }}
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.84rem', borderRadius: 'var(--radius-pill)' }}
              >
                <Heart size={14} fill={isFav ? 'var(--accent-terracotta)' : 'none'} color={isFav ? 'var(--accent-terracotta)' : 'var(--text-secondary)'} />
                <span style={{ color: isFav ? 'var(--accent-terracotta)' : 'inherit' }}>{isFav ? (t ? t('artwork.saved', 'Saved') : 'Saved') : (t ? t('artwork.save', 'Save') : 'Save')}</span>
              </motion.button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', borderTop: '1px solid var(--border-hairline)', paddingTop: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              <Landmark size={14} style={{ color: 'var(--text-tertiary)' }} />
              <span><strong>{artwork.museum || artwork.location}</strong>{artwork.museumCity ? ` · ${artwork.museumCity}` : ''}</span>
            </div>
            {artwork.museumUrl && (
              <a
                href={artwork.museumUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline"
                style={{ fontSize: '0.74rem', padding: '3px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none', borderRadius: 'var(--radius-pill)' }}
              >
                <span>{t ? t('artwork.visitOfficialPage', 'Official Museum Page') : 'Official Museum Page'}</span>
                <ExternalLink size={11} />
              </a>
            )}
          </div>
        </motion.div>

        {/* Main Content Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '2rem', alignItems: 'start', marginBottom: '3rem' }}>
          {/* Image Stage */}
          <motion.div
            className="card"
            style={{ padding: '0.9rem', overflow: 'hidden' }}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.06, ease: EASE_OUT }}
          >
            <div
              style={{
                width: '100%', height: '460px', backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)', overflow: 'hidden',
                cursor: 'zoom-in', position: 'relative'
              }}
              onClick={() => setIsZoomed(true)}
            >
              <ArtworkImage artworkId={artwork.id} alt={formattedTitle} title={formattedTitle} fit="contain" showMetaBadge={true} />
              
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowUploadModal(true);
                }}
                aria-label={t ? t('artwork.replaceImage', '更换图片') : '更换图片'}
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  left: '12px',
                  width: '30px',
                  height: '30px',
                  padding: 0,
                  borderRadius: '50%',
                  backgroundColor: 'rgba(0,0,0,0.65)',
                  color: 'rgba(255,255,255,0.94)',
                  backdropFilter: 'blur(6px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255,255,255,0.2)',
                  cursor: 'pointer',
                  zIndex: 3
                }}
              >
                <Camera size={13} />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsZoomed(true);
                }}
                aria-label={t ? t('artwork.viewFullSize', 'View full size') : 'View full size'}
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  right: '12px',
                  width: '30px',
                  height: '30px',
                  padding: 0,
                  borderRadius: '50%',
                  backgroundColor: 'rgba(0,0,0,0.65)',
                  color: 'rgba(255,255,255,0.94)',
                  backdropFilter: 'blur(6px)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(255,255,255,0.2)',
                  cursor: 'pointer',
                  zIndex: 3
                }}
              >
                <Maximize2 size={13} />
              </button>
            </div>
          </motion.div>

          {/* Details Panel */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
            {/* Curatorial Notes */}
            <motion.div
              className="card"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.09, ease: EASE_OUT }}
            >
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', fontWeight: 650, marginBottom: '0.6rem' }}>
                {t ? t('artwork.curatorialNotes', 'Curatorial Notes & Historical Analysis') : 'Curatorial Notes & Historical Analysis'}
              </div>
              <p style={{ fontSize: '0.96rem', lineHeight: '1.8', color: 'var(--text-primary)', margin: 0 }}>
                {l ? l(artwork, 'notes', 'artworks') : artwork.notes}
              </p>
            </motion.div>

            {/* Knowledge Points */}
            {artwork.knowledgePoints && artwork.knowledgePoints.length > 0 && (
              <motion.div
                className="card"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderLeft: `3px solid ${isArch ? 'var(--accent-sage)' : 'var(--accent-blue)'}`
                }}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.12, ease: EASE_OUT }}
              >
                <div style={{
                  fontSize: '0.72rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: isArch ? 'var(--accent-sage)' : 'var(--accent-blue)',
                  fontWeight: 650,
                  marginBottom: '0.75rem'
                }}>
                  {t ? t('artwork.keyPoints', 'Key Examination Points') : 'Key Examination Points'}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  {(lArray ? lArray(artwork, 'knowledgePoints', 'artworks') : artwork.knowledgePoints).map((kp, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '9px', alignItems: 'flex-start' }}>
                      <CheckCircle2 size={15} style={{ color: isArch ? 'var(--accent-sage)' : 'var(--accent-blue)', marginTop: '3px', flexShrink: 0 }} />
                      <span style={{ fontSize: '0.9rem', color: 'var(--text-primary)', lineHeight: '1.6' }}>{kp}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* AI Analysis Section */}
        <motion.div
          className="card-editorial"
          style={{ marginBottom: '3rem' }}
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.15, ease: EASE_OUT }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
              <div style={{
                width: '36px', height: '36px', borderRadius: '50%',
                backgroundColor: 'var(--accent-blue-subtle)',
                border: '1px solid var(--accent-blue-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'var(--accent-blue)'
              }}>
                <Bot size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.12rem', fontFamily: 'var(--font-serif)', margin: 0 }}>{t ? t('artwork.aiSectionTitle', 'AI Academic Analysis') : 'AI Academic Analysis'}</h3>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{t ? t('artwork.aiSectionDesc', 'Formal analysis, iconography & historical context') : 'Formal analysis, iconography & historical context'}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <motion.button
                className="btn btn-outline"
                onClick={() => openAiAssistant && openAiAssistant({
                  title: formattedTitle,
                  artistName: artist.name,
                  movementName: movement.name,
                  details: artwork.notes
                })}
                whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.15, ease: EASE_OUT } } : undefined}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.975, transition: { duration: 0.12, ease: EASE_OUT } }}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: 'var(--radius-pill)' }}
              >
                <MessageSquareText size={14} style={{ color: 'var(--accent-blue)' }} />
                <span>{t ? t('artwork.discussWithAi', 'Discuss with AI Tutor') : 'Discuss with AI Tutor'}</span>
              </motion.button>

              <motion.button
                className="btn btn-primary"
                onClick={handleAiAnalysis}
                disabled={aiLoading}
                whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.15, ease: EASE_OUT } } : undefined}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.975, transition: { duration: 0.12, ease: EASE_OUT } }}
                style={{ borderRadius: 'var(--radius-pill)' }}
              >
                {aiLoading ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>{t ? t('artwork.aiGenerating', 'Analyzing...') : 'Analyzing...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>{t ? t('artwork.inPageAnalysis', 'In-Page Deep Dive') : 'In-Page Deep Dive'}</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>

          {aiError && (
            <div style={{ color: 'var(--accent-terracotta)', fontSize: '0.84rem', margin: '0.75rem 0', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <AlertCircle size={14} /> {aiError}
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {aiAnalysis ? (
              <motion.div
                key="ai-analysis"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT }}
                style={{
                  backgroundColor: 'var(--bg-subtle)', padding: '1.35rem',
                  borderRadius: 'var(--radius-sm)', marginTop: '0.8rem',
                  border: '1px solid var(--border-hairline)',
                  whiteSpace: 'pre-wrap', lineHeight: '1.8', fontSize: '0.92rem', color: 'var(--text-primary)'
                }}
              >
                {aiAnalysis}
              </motion.div>
            ) : (
              <motion.div
                key="ai-placeholder"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                style={{
                  backgroundColor: 'var(--bg-subtle)', padding: '1.35rem',
                  borderRadius: 'var(--radius-sm)', marginTop: '0.5rem',
                  border: '1px solid var(--border-hairline)',
                  textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem'
                }}
              >
                {t ? t('artwork.aiPlaceholder', '尚未生成深度学术解析') : 'No academic interpretation generated yet.'}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Fullscreen Lightbox */}
        <AnimatePresence>
          {isZoomed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              className="modal-backdrop"
              onClick={() => setIsZoomed(false)}
            >
              <motion.button
                type="button"
                className="modal-close"
                onClick={() => setIsZoomed(false)}
                aria-label={t ? t('modal.cancel', 'Close') : 'Close'}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.18, delay: shouldReduceMotion ? 0 : 0.04, ease: EASE_OUT }}
              >
                <X size={18} />
              </motion.button>

              <motion.div
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.22, ease: EASE_OUT }}
                style={{ maxWidth: '90vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ maxHeight: '82vh', maxWidth: '90vw', overflow: 'hidden', borderRadius: 'var(--radius-sm)' }}>
                  <ArtworkImage
                    artworkId={artwork.id}
                    alt={formattedTitle}
                    title={formattedTitle}
                    fit="contain"
                    style={{ maxHeight: '80vh', maxWidth: '88vw' }}
                  />
                </div>
                <div style={{ marginTop: '0.75rem', textAlign: 'center', color: 'rgba(255,255,255,0.9)' }}>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.1rem', fontWeight: 500 }}>{formattedTitle}</div>
                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.75)' }}>
                    {artist.englishName || artist.name} · {artwork.date} · {artwork.location}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Image Upload Modal */}
        <ImageUploadModal
          isOpen={showUploadModal}
          onClose={() => setShowUploadModal(false)}
          targetType="artwork"
          targetId={artwork.id}
          title={formattedTitle}
        />
      </motion.div>
  );
}
