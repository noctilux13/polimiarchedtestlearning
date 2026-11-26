import React, { useContext, useState, useRef, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AppContext } from '../context/AppContext';
import { Compass, History, Brain, Award, Settings as SettingsIcon, Globe, ChevronDown, Check, Sun, Moon, Layers, Landmark } from 'lucide-react';

export default function Navbar() {
  const location = useLocation();
  const { t, language, setLanguage, archedTrack, setArchedTrack, LANGUAGES, isDark, toggleTheme } = useContext(AppContext);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const langMenuRef = useRef(null);

  const currentLang = LANGUAGES.find(l => l.code === language) || LANGUAGES[0];

  const NAV_ITEMS = [
    { to: '/', label: t('nav.overview', '全景'), icon: Compass, end: true },
    { to: '/explorer', label: t('nav.explorer', '全球探索'), icon: Globe, badge: '3D' },
    { to: '/timeline', label: t('nav.timeline', '时间轴'), icon: History },
    { to: '/quiz', label: t('nav.quiz', '测验'), icon: Brain },
    { to: '/flashcards', label: t('nav.flashcards', '记忆卡'), icon: Layers },
    { to: '/simulator', label: t('nav.simulator', 'ARCHED模考'), icon: Landmark },
    { to: '/dashboard', label: t('nav.dashboard', '看板'), icon: Award },
    { to: '/settings', label: t('nav.settings', '设置'), icon: SettingsIcon },
  ];

  // Determine which nav item is active
  const activeIndex = NAV_ITEMS.findIndex(item => {
    if (item.end) return location.pathname === item.to;
    return location.pathname.startsWith(item.to);
  });

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setShowLangMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <nav className="navbar">
      <NavLink to="/" className="nav-brand" style={{ textDecoration: 'none' }}>
        <span className="nav-brand-badge"></span>
        <span style={{ fontFamily: 'var(--font-serif)', fontWeight: 600 }}>{t('nav.brand', 'Art & Architecture')}</span>
      </NavLink>

      {/* Navigation Links */}
      <div className="nav-links">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeIndex === idx;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className="nav-link"
                style={{
                  color: isActive ? 'var(--text-primary)' : undefined,
                  fontWeight: isActive ? 550 : undefined,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="nav-active-indicator"
                    className="nav-indicator"
                    transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.5 }}
                  />
                )}
                <Icon size={14} style={{ position: 'relative', zIndex: 1 }} />
                <span style={{ position: 'relative', zIndex: 1 }}>{item.label}</span>
                {item.badge && (
                  <span
                    style={{
                      position: 'relative',
                      zIndex: 1,
                      fontSize: '0.62rem',
                      lineHeight: 1,
                      padding: '2px 5px',
                      borderRadius: 'var(--radius-pill)',
                      backgroundColor: isActive ? 'var(--text-primary)' : 'var(--bg-subtle)',
                      color: isActive ? 'var(--bg-canvas)' : 'var(--accent-blue)',
                      border: '1px solid var(--border-hairline)',
                      fontWeight: 700,
                      letterSpacing: '0.04em'
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>

        {/* Right side controls (ARCHED Track Toggle, Night Mode & Language Selector) */}
        <div className="nav-controls" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {/* EN / IT ARCHED Artwork Title Track Switcher */}
          <div
            className="arched-track-switch"
            role="group"
            aria-label={t('nav.archedTrack', 'ARCHED 考纲作品名')}
            title={t('nav.archedTrack', '切换作品规范命名：英语 ARCHED / 意语 ARCHED')}
          >
            {[
              { id: 'en', label: t('nav.archedEn', '英语 ARCHED'), shortLabel: 'EN' },
              { id: 'it', label: t('nav.archedIt', '意语 ARCHED'), shortLabel: 'IT' }
            ].map((trackOpt) => {
              const isSelected = (archedTrack || 'en') === trackOpt.id;
              return (
                <button
                  key={trackOpt.id}
                  type="button"
                  onClick={() => setArchedTrack(trackOpt.id)}
                  className={`arched-track-btn ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="arched-track-pill"
                      className="arched-track-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  <span className="arched-track-label-full">{trackOpt.label}</span>
                  <span className="arched-track-label-short">{trackOpt.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Night / Light Mode Toggle Button */}
          <motion.button
          type="button"
          className="btn btn-outline"
          onClick={toggleTheme}
          whileHover={{ scale: 1.08, transition: { type: 'spring', stiffness: 400, damping: 18 } }}
          whileTap={{ scale: 0.92 }}
          style={{
            width: '32px',
            height: '32px',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 'var(--radius-pill)',
            border: '1px solid var(--border-subtle)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
            cursor: 'pointer'
          }}
          title={isDark ? (t('settings.lightMode') || '切换为日间明亮模式') : (t('settings.darkMode') || '切换为夜间深邃模式')}
          aria-label="Toggle Night Mode"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={isDark ? 'dark' : 'light'}
              initial={{ opacity: 0, rotate: -70, scale: 0.6 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 70, scale: 0.6 }}
              transition={{ type: 'spring', stiffness: 320, damping: 20 }}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              {isDark ? (
                <Moon size={14} style={{ color: '#cbd5e1' }} />
              ) : (
                <Sun size={14} style={{ color: '#d97706' }} />
              )}
            </motion.div>
          </AnimatePresence>
        </motion.button>

        {/* Language Selector Dropdown */}
        <div ref={langMenuRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setShowLangMenu(!showLangMenu)}
            style={{
              padding: '0.35rem 0.65rem',
              fontSize: '0.78rem',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid var(--border-subtle)',
              backgroundColor: showLangMenu ? 'var(--bg-subtle)' : 'var(--bg-surface)'
            }}
            title={t('nav.language', '选择语言 / Select Language')}
          >
            <Globe size={13} style={{ color: 'var(--text-secondary)' }} />
            <span>{currentLang.flag}</span>
            <span style={{ fontWeight: 550 }}>{currentLang.name}</span>
            <ChevronDown size={11} style={{ opacity: 0.6, transform: showLangMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
          </button>

          <AnimatePresence>
            {showLangMenu && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  zIndex: 100,
                  minWidth: '140px',
                  transformOrigin: 'top right',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-hairline)',
                  boxShadow: 'var(--shadow-modal)',
                  padding: '4px',
                  overflow: 'hidden'
                }}
              >
                {LANGUAGES.map((langItem) => {
                  const isSelected = language === langItem.code;
                  return (
                    <button
                      key={langItem.code}
                      type="button"
                      onClick={() => {
                        setLanguage(langItem.code);
                        setShowLangMenu(false);
                      }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '7px 10px',
                        borderRadius: 'var(--radius-xs)',
                        border: 'none',
                        backgroundColor: isSelected ? 'var(--bg-subtle)' : 'transparent',
                        color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                        fontSize: '0.82rem',
                        fontWeight: isSelected ? 600 : 400,
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = 'var(--bg-subtle)'; }}
                      onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent'; }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{langItem.flag}</span>
                        <span>{langItem.label}</span>
                      </div>
                      {isSelected && <Check size={13} style={{ color: 'var(--accent-primary)' }} />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </nav>
  );
}
