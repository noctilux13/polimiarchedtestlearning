import React, { useContext, useState, useMemo, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { artData } from '../data/artData';
import { AppContext } from '../context/appContextValue';
import { generateStudyReport } from '../services/aiService';
import { ArtworkImage } from '../components/ArtworkImage';
import {
  BookOpen,
  Sparkles,
  Bot,
  Loader2,
  RotateCcw,
  AlertCircle,
  Award,
  TrendingUp,
  BrainCircuit,
  Layers,
  ArrowRight,
  Clock,
  Target
} from 'lucide-react';

const EASE = [0.23, 1, 0.32, 1];

const DOMAINS_CONFIG = [
  { key: 'architecture_history', labelZh: '建筑史', labelEn: 'Architecture History', angle: -90 },
  { key: 'art_history', labelZh: '艺术史', labelEn: 'Art History', angle: -18 },
  { key: 'geometry_spatial', labelZh: '空间与几何', labelEn: 'Spatial Reasoning', angle: 54 },
  { key: 'drawing_representation', labelZh: '图纸与技法', labelEn: 'Design Drawing', angle: 126 },
  { key: 'general_culture', labelZh: '常识与文化', labelEn: 'General Culture', angle: 198 }
];

export default function Dashboard() {
  const { progress, resetProgress, formatArtworkTitle, language, t } = useContext(AppContext);
  const [report, setReport] = useState('');
  const [loadingReport, setLoadingReport] = useState(false);
  const [errorReport, setErrorReport] = useState('');

  const isEn = language === 'en' || language === 'it';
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

  const allArtworks = useMemo(() => {
    return artData.flatMap(m =>
      m.artists.flatMap(a =>
        a.artworks.map(w => ({
          ...w,
          artistName: a.name,
          artistId: a.id,
          movementName: m.name,
          movementId: m.id
        }))
      )
    );
  }, []);

  const totalArtworks = allArtworks.length;
  const viewedCount = (progress.viewedArtworks || []).length;
  const viewPercentage = Math.round((viewedCount / totalArtworks) * 100) || 0;
  const masteryPercentage = Math.round(progress.masteryLevel || 0);
  const favoritedArtworks = allArtworks.filter(w => (progress.favorites || []).includes(w.id));

  // --- Domain Competency Calculations ---
  const domainScores = useMemo(() => {
    const statsMap = progress.domainStats || {};
    return DOMAINS_CONFIG.map(dom => {
      const stats = statsMap[dom.key] || { attempts: 0, correct: 0 };
      let score = 0;
      if (stats.attempts > 0) {
        score = Math.round((stats.correct / stats.attempts) * 100);
      } else {
        // Fallback baseline estimation based on catalog exploration
        score = Math.min(65, Math.round(viewPercentage * 0.5));
      }
      return {
        ...dom,
        attempts: stats.attempts,
        correct: stats.correct,
        score: Math.max(10, Math.min(100, score))
      };
    });
  }, [progress.domainStats, viewPercentage]);

  // Average domain score
  const avgDomainAccuracy = useMemo(() => {
    const total = domainScores.reduce((acc, d) => acc + d.score, 0);
    return Math.round(total / domainScores.length);
  }, [domainScores]);

  // --- Exam History Analysis ---
  const examHistory = useMemo(() => progress.examHistory || [], [progress.examHistory]);
  const examStats = useMemo(() => {
    if (examHistory.length === 0) {
      return { count: 0, avgPct: 0, bestScore: 0, totalPenalties: 0, latest: null, latestPct: 0 };
    }
    const count = examHistory.length;
    let sumPct = 0;
    let best = 0;
    let penalties = 0;
    let latestPct = 0;

    examHistory.forEach((item, idx) => {
      const itemScore = item.rawScore ?? item.score ?? 0;
      const pct = typeof item.percentage === 'number'
        ? item.percentage
        : (item.maxScore ? Math.round((itemScore / item.maxScore) * 100) : 0) || 0;
      sumPct += pct;
      if (itemScore > best) best = itemScore;
      const penaltyRate = item.scoringMode === 'polimi' ? 0.25 : 0.25;
      penalties += (item.wrongCount || 0) * penaltyRate;
      if (idx === count - 1) latestPct = pct;
    });

    return {
      count,
      avgPct: Math.round(sumPct / count),
      bestScore: Number(best.toFixed(2)),
      totalPenalties: Number(penalties.toFixed(2)),
      latest: examHistory[examHistory.length - 1],
      latestPct
    };
  }, [examHistory]);

  // --- ARCHED Readiness Index ---
  const readinessIndex = useMemo(() => {
    const coveragePart = viewPercentage * 0.25;
    const domainPart = avgDomainAccuracy * 0.35;
    const examPart = examStats.count > 0 ? examStats.avgPct * 0.4 : masteryPercentage * 0.4;
    return Math.min(100, Math.round(coveragePart + domainPart + examPart));
  }, [viewPercentage, avgDomainAccuracy, examStats, masteryPercentage]);

  const readinessTier = useMemo(() => {
    if (readinessIndex >= 85) return { label: isEn ? 'Polimi Ready' : '全真达标', chip: 'chip-green', color: 'var(--accent-sage)' };
    if (readinessIndex >= 70) return { label: isEn ? 'Sprint Target' : '强化冲刺', chip: 'chip-blue', color: 'var(--accent-blue)' };
    if (readinessIndex >= 45) return { label: isEn ? 'Consolidating' : '考点深化', chip: 'chip-yellow', color: 'var(--accent-ochre)' };
    return { label: isEn ? 'Foundation Stage' : '蓄力起跑', chip: 'chip-terracotta', color: 'var(--accent-terracotta)' };
  }, [readinessIndex, isEn]);

  // --- Mistakes Notebook Active Count ---
  const wrongQuestionsMap = progress.wrongQuestions || {};
  const activeWrongQuestionsCount = Object.keys(wrongQuestionsMap).length;

  // --- Leitner SRS Distribution ---
  const srsStats = useMemo(() => {
    const cardsMap = progress.srsCards || {};
    const boxes = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let dueCount = 0;
    const now = Date.now();

    Object.values(cardsMap).forEach(item => {
      const box = item.box || 1;
      boxes[box] = (boxes[box] || 0) + 1;
      if (item.nextReview && item.nextReview <= now) {
        dueCount++;
      }
    });

    const totalActiveCards = Object.keys(cardsMap).length;
    return { boxes, dueCount, totalActiveCards };
  }, [progress.srsCards]);

  // SVG Radar Points calculation
  const radarSvgData = useMemo(() => {
    const cx = 135;
    const cy = 135;
    const maxR = 95;

    const getCoord = (angleDeg, r) => {
      const rad = (angleDeg * Math.PI) / 180;
      return {
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad)
      };
    };

    // Concentric Web Polygons (20%, 40%, 60%, 80%, 100%)
    const webs = [0.2, 0.4, 0.6, 0.8, 1.0].map(ratio => {
      const points = DOMAINS_CONFIG.map(d => {
        const pt = getCoord(d.angle, maxR * ratio);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      }).join(' ');
      return { ratio, points };
    });

    // Data polygon
    const dataPoints = domainScores.map(d => {
      const r = (d.score / 100) * maxR;
      const pt = getCoord(d.angle, r);
      return { ...pt, score: d.score, label: isEn ? d.labelEn : d.labelZh };
    });

    const polygonPointsString = dataPoints.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    // Axis lines and label placements
    const axes = DOMAINS_CONFIG.map(d => {
      const end = getCoord(d.angle, maxR);
      const labelPt = getCoord(d.angle, maxR + 20);
      return { d, end, labelPt };
    });

    return { cx, cy, webs, dataPoints, polygonPointsString, axes };
  }, [domainScores, isEn]);

  const handleGenerateReport = async () => {
    setLoadingReport(true);
    setErrorReport('');
    try {
      const res = await generateStudyReport(progress);
      setReport(res);
    } catch (err) {
      setErrorReport(err.message || (isEn ? 'Report generation failed.' : '诊断报告生成失败，请稍后重试。'));
    } finally {
      setLoadingReport(false);
    }
  };

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
        animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE }}
        className="container"
        style={{ maxWidth: '980px', paddingBottom: '3.5rem' }}
      >
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <div className="chip chip-blue" style={{ marginBottom: '0.85rem' }}>
            <Award size={12} /> {t ? t('nav.dashboard', 'Dashboard') : 'ARCHED 备考与学习看板'}
          </div>
          <h1 style={{ marginBottom: '0.4rem', fontFamily: 'var(--font-serif)', fontWeight: 600 }}>
            {t ? t('dashboard.title', 'ARCHED 备战与学习进阶全景') : 'ARCHED 备战与学习进阶全景'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', maxWidth: '620px', margin: '0 auto', lineHeight: '1.6' }}>
            {t
              ? t('dashboard.subtitle', '全景追踪 16 个艺术与建筑流派、154 座欧洲经典地标与大师原作的研考覆盖度、考纲五维能力雷达与全真模考走势。')
              : '全景追踪艺术与建筑流派、欧洲经典地标与大师原作研考覆盖度、考纲五维能力雷达与模考走势。'}
          </p>
        </div>

        {/* Top 4 Core Metrics Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.2rem', marginBottom: '2rem' }}>
          {/* Readiness Index */}
          <motion.div
            className="card card-highlight-sage"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.03, ease: EASE }}
            whileHover={canHover && !shouldReduceMotion ? { y: -2, transition: { duration: 0.16, ease: EASE } } : undefined}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <span className={`chip ${readinessTier.chip}`} style={{ fontSize: '0.72rem' }}>
                <Target size={11} /> {readinessTier.label}
              </span>
              <span style={{ fontSize: '0.82rem', color: readinessTier.color, fontWeight: 700 }}>
                {readinessIndex}%
              </span>
            </div>
            <div style={{ fontSize: '2.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
              {readinessIndex} <span style={{ fontSize: '1rem', color: 'var(--text-tertiary)', fontWeight: 400, fontFamily: 'var(--font-sans)' }}>/ 100</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.85rem' }}>
              ARCHED 综合成熟度指数
            </div>
          </motion.div>

          {/* Catalog Coverage */}
          <motion.div
            className="card card-highlight-blue"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.06, ease: EASE }}
            whileHover={canHover && !shouldReduceMotion ? { y: -2, transition: { duration: 0.16, ease: EASE } } : undefined}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <span className="chip chip-blue" style={{ fontSize: '0.72rem' }}>
                <BookOpen size={11} /> 考纲图谱覆盖
              </span>
              <span style={{ fontSize: '0.82rem', color: 'var(--accent-blue)', fontWeight: 650 }}>{viewPercentage}%</span>
            </div>
            <div style={{ fontSize: '2.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
              {viewedCount} <span style={{ fontSize: '1rem', color: 'var(--text-tertiary)', fontWeight: 400, fontFamily: 'var(--font-sans)' }}>/ {totalArtworks}</span>
            </div>
            <div style={{ marginTop: '0.85rem', width: '100%', backgroundColor: 'var(--bg-subtle)', height: '4px', borderRadius: 'var(--radius-pill)', overflow: 'hidden' }}>
              <motion.div
                initial={shouldReduceMotion ? { opacity: 0 } : { scaleX: 0 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { scaleX: viewPercentage / 100 }}
                transition={{ duration: 0.26, delay: shouldReduceMotion ? 0 : 0.12, ease: EASE }}
                style={{ width: '100%', height: '100%', transformOrigin: 'left', backgroundColor: 'var(--accent-blue)', borderRadius: 'var(--radius-pill)' }}
              />
            </div>
          </motion.div>

          {/* Mistakes Notebook */}
          <motion.div
            className="card card-highlight-terracotta"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.09, ease: EASE }}
            whileHover={canHover && !shouldReduceMotion ? { y: -2, transition: { duration: 0.16, ease: EASE } } : undefined}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <span className="chip chip-terracotta" style={{ fontSize: '0.72rem' }}>
                <BrainCircuit size={11} /> 错题攻坚本
              </span>
              {activeWrongQuestionsCount > 0 ? (
                <Link to="/quiz?mode=mistakes" style={{ fontSize: '0.74rem', color: 'var(--accent-terracotta)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                  攻坚 <ArrowRight size={10} />
                </Link>
              ) : (
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-sage)', fontWeight: 600 }}>全清零</span>
              )}
            </div>
            <div style={{ fontSize: '2.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
              {activeWrongQuestionsCount} <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', fontWeight: 400, fontFamily: 'var(--font-sans)' }}>道待强化</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.85rem' }}>
              连续2次答对自动移出
            </div>
          </motion.div>

          {/* Leitner SRS Flashcards */}
          <motion.div
            className="card"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : 0.12, ease: EASE }}
            whileHover={canHover && !shouldReduceMotion ? { y: -2, transition: { duration: 0.16, ease: EASE } } : undefined}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <span className="chip chip-sage" style={{ fontSize: '0.72rem' }}>
                <Layers size={11} /> Leitner 记忆盒
              </span>
              <Link to="/flashcards" style={{ fontSize: '0.74rem', color: 'var(--accent-sage)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                复习 <ArrowRight size={10} />
              </Link>
            </div>
            <div style={{ fontSize: '2.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
              {srsStats.dueCount} <span style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', fontWeight: 400, fontFamily: 'var(--font-sans)' }}>张今日到期</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.85rem' }}>
              Box 5 (掌握): {srsStats.boxes[5] || 0} 张
            </div>
          </motion.div>
        </div>

        {/* Section 2: 5-Domain Radar & Mock Exam Trajectory (Split 2-Column) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: '1.4rem', marginBottom: '2.5rem' }}>
          {/* Radar Chart Card */}
          <motion.div
            className="card-editorial"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: shouldReduceMotion ? 0 : 0.12, ease: EASE }}
            style={{ display: 'flex', flexDirection: 'column' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border-hairline)' }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.15rem', margin: 0, fontWeight: 600 }}>
                  ARCHED 考纲五维能力雷达
                </h3>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  基于真题分类测验答题正误率与考纲权重生成
                </span>
              </div>
              <span className="chip chip-blue" style={{ fontSize: '0.72rem' }}>
                均分 {avgDomainAccuracy}%
              </span>
            </div>

            {/* Pure SVG Radar Graphic */}
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '0.6rem 0' }}>
              <svg width="270" height="270" viewBox="0 0 270 270" style={{ overflow: 'visible' }}>
                {/* Background Concentric Webs */}
                {radarSvgData.webs.map((w, idx) => (
                  <polygon
                    key={idx}
                    points={w.points}
                    fill={idx === radarSvgData.webs.length - 1 ? 'var(--bg-subtle)' : 'none'}
                    stroke="var(--border-hairline)"
                    strokeWidth="1"
                    strokeDasharray={idx < radarSvgData.webs.length - 1 ? '3 3' : 'none'}
                  />
                ))}

                {/* Radial Axis Lines */}
                {radarSvgData.axes.map((ax, idx) => (
                  <line
                    key={idx}
                    x1={radarSvgData.cx}
                    y1={radarSvgData.cy}
                    x2={ax.end.x}
                    y2={ax.end.y}
                    stroke="var(--border-hairline)"
                    strokeWidth="1"
                  />
                ))}

                {/* Data Fill Polygon & Vertex Dots */}
                <motion.g
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                  transition={{ duration: 0.26, delay: shouldReduceMotion ? 0 : 0.14, ease: EASE }}
                  style={{ transformBox: 'view-box', transformOrigin: `${radarSvgData.cx}px ${radarSvgData.cy}px` }}
                >
                  <polygon
                    points={radarSvgData.polygonPointsString}
                    fill="rgba(56, 189, 248, 0.18)"
                    stroke="var(--accent-blue)"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />

                  {/* Data Vertex Dots */}
                  {radarSvgData.dataPoints.map((pt, idx) => (
                    <g key={idx}>
                      <circle cx={pt.x} cy={pt.y} r="4" fill="var(--accent-blue)" stroke="var(--bg-surface)" strokeWidth="2" />
                      <text
                        x={pt.x}
                        y={pt.y - 7}
                        textAnchor="middle"
                        fill="var(--accent-blue)"
                        fontSize="9"
                        fontWeight="650"
                      >
                        {pt.score}%
                      </text>
                    </g>
                  ))}
                </motion.g>

                {/* Axis Labels */}
                {radarSvgData.axes.map((ax, idx) => (
                  <text
                    key={idx}
                    x={ax.labelPt.x}
                    y={ax.labelPt.y + (ax.d.angle === -90 ? -4 : ax.d.angle === 54 || ax.d.angle === 126 ? 8 : 4)}
                    textAnchor="middle"
                    fill="var(--text-secondary)"
                    fontSize="10"
                    fontFamily="var(--font-sans)"
                    fontWeight="500"
                  >
                    {isEn ? ax.d.labelEn : ax.d.labelZh}
                  </text>
                ))}
              </svg>
            </div>

            {/* Domain Breakdown Bars */}
            <div style={{ marginTop: 'auto', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {domainScores.map(d => (
                <div key={d.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{isEn ? d.labelEn : d.labelZh}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '130px' }}>
                    <div style={{ flex: 1, height: '4px', backgroundColor: 'var(--bg-subtle)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: `${d.score}%`, height: '100%', backgroundColor: 'var(--accent-blue)', borderRadius: '2px' }} />
                    </div>
                    <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-primary)', width: '30px', textAlign: 'right' }}>
                      {d.score}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Exam Simulator Trajectory & Score Analytics */}
          <motion.div
            className="card-editorial"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: shouldReduceMotion ? 0 : 0.15, ease: EASE }}
            style={{ display: 'flex', flexDirection: 'column' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border-hairline)' }}>
              <div>
                <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.15rem', margin: 0, fontWeight: 600 }}>
                  全真模考走势与扣分分析
                </h3>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  米兰理工 / CISIA 倒扣分机制与答题轨迹
                </span>
              </div>
              <Link to="/simulator" className="btn btn-outline" style={{ fontSize: '0.74rem', padding: '3px 10px', borderRadius: 'var(--radius-pill)' }}>
                进入模考
              </Link>
            </div>

            {examHistory.length > 0 ? (
              <>
                {/* Metric Summary Badges */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.8rem', marginBottom: '1.4rem' }}>
                  <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>模考轮次</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--text-primary)' }}>
                      {examStats.count}
                    </div>
                  </div>
                  <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>最高得分</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--accent-sage)' }}>
                      {examStats.bestScore}
                    </div>
                  </div>
                  <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>扣分损失</div>
                    <div style={{ fontSize: '1.3rem', fontWeight: 600, fontFamily: 'var(--font-serif)', color: 'var(--accent-terracotta)' }}>
                      -{examStats.totalPenalties}
                    </div>
                  </div>
                </div>

                {/* Score Progression Sparkline */}
                <div style={{ marginBottom: '1.2rem' }}>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.4rem', display: 'flex', justifyContent: 'space-between' }}>
                    <span>近 {Math.min(8, examHistory.length)} 轮正确率走向</span>
                    <span>最新得分: {examStats.latest ? `${examStats.latest.rawScore ?? examStats.latest.score ?? 0}分 (${examStats.latestPct}%)` : '--'}</span>
                  </div>
                  <div style={{ width: '100%', height: '80px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)', padding: '8px 12px', display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
                    {examHistory.slice(-8).map((ex, idx) => {
                      const exScore = ex.rawScore ?? ex.score ?? 0;
                      const pct = typeof ex.percentage === 'number'
                        ? ex.percentage
                        : (ex.maxScore ? Math.round((exScore / ex.maxScore) * 100) : 0) || 0;
                      const barH = Math.max(12, Math.round((pct / 100) * 58));
                      return (
                        <div key={idx} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                          <span style={{ fontSize: '0.64rem', color: 'var(--text-secondary)' }}>{pct}%</span>
                          <motion.div
                            initial={shouldReduceMotion ? { opacity: 0 } : { scaleY: 0 }}
                            animate={shouldReduceMotion ? { opacity: 1 } : { scaleY: 1 }}
                            transition={{ duration: 0.24, delay: shouldReduceMotion ? 0 : Math.min(idx * 0.03, 0.21), ease: EASE }}
                            style={{
                              width: '100%',
                              maxWidth: '24px',
                              height: `${barH}px`,
                              transformOrigin: 'bottom',
                              backgroundColor: pct >= 80 ? 'var(--accent-sage)' : pct >= 60 ? 'var(--accent-blue)' : 'var(--accent-terracotta)',
                              borderRadius: '3px 3px 0 0'
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Exams List */}
                <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {examHistory.slice(-3).reverse().map((ex, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.8rem', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-xs)', fontSize: '0.78rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock size={12} style={{ color: 'var(--text-secondary)' }} />
                        <span style={{ color: 'var(--text-secondary)' }}>{new Date(ex.date).toLocaleDateString()}</span>
                        <span className="chip chip-neutral" style={{ fontSize: '0.66rem', padding: '1px 5px' }}>
                          {ex.fiveOptionMode ? '5选1 (CISIA)' : '4选1'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ color: 'var(--accent-sage)', fontWeight: 650 }}>+{ex.correctCount} 对</span>
                        <span style={{ color: 'var(--accent-terracotta)', fontSize: '0.72rem' }}>-{ex.wrongCount} 错</span>
                        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{ex.rawScore ?? ex.score ?? 0}分</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)', fontSize: '0.86rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                <TrendingUp size={28} style={{ opacity: 0.4 }} />
                <div>暂无全真模考记录</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', maxWidth: '300px' }}>
                  进入全真模拟考场，体验米兰理工 30 分制、CISIA 五选一单选与扣分规则，建立您的模考档案。
                </div>
                <Link to="/simulator" className="btn btn-primary" style={{ fontSize: '0.78rem', borderRadius: 'var(--radius-pill)', marginTop: '0.4rem' }}>
                  开始第一轮全真模考
                </Link>
              </div>
            )}
          </motion.div>
        </div>

        {/* Section 3: Favorites / Saved Works with Canonical Titles */}
        <div style={{ marginBottom: '2.8rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '1.2rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border-hairline)' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.35rem', fontWeight: 500, margin: 0 }}>
              {t ? t('dashboard.favoritesTitle', '我的珍藏名作与经典建筑') : '我的珍藏名作与经典建筑'} <span style={{ fontSize: '0.84rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)' }}>({favoritedArtworks.length})</span>
            </h2>
          </div>
          {favoritedArtworks.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1.1rem' }}>
              {favoritedArtworks.map((w, idx) => (
                <motion.div
                  key={w.id}
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: shouldReduceMotion ? 0 : Math.min(idx * 0.03, 0.21), ease: EASE }}
                  whileHover={canHover && !shouldReduceMotion ? { y: -2, scale: 1.01, transition: { duration: 0.16, ease: EASE } } : undefined}
                >
                  <Link to={`/artwork/${w.movementId}/${w.artistId}/${w.id}`}>
                    <div className="card" style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', padding: '0.9rem' }}>
                      <div style={{ width: '52px', height: '52px', borderRadius: 'var(--radius-sm)', overflow: 'hidden', backgroundColor: 'var(--bg-subtle)', flexShrink: 0 }}>
                        <ArtworkImage artworkId={w.id} alt={formatArtworkTitle(w)} className="w-full h-full object-cover" />
                      </div>
                      <div style={{ overflow: 'hidden' }}>
                        <h4 style={{ fontSize: '0.88rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', fontFamily: 'var(--font-serif)', fontWeight: 600, margin: '0 0 2px 0' }}>
                          {formatArtworkTitle(w)}
                        </h4>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{w.artistName} · {w.movementName}</div>
                      </div>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '2.5rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-hairline)', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              {t ? t('dashboard.emptyFavorites', '暂无收藏作品') : (isEn ? 'No saved artworks' : '暂无收藏作品')}
            </div>
          )}
        </div>

        {/* Section 4: AI Personalized Study Diagnosis */}
        <motion.div
          className="card-editorial"
          style={{ marginBottom: '2.8rem' }}
          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: shouldReduceMotion ? 0 : 0.16, ease: EASE }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.2rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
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
                <h2 style={{ fontSize: '1.15rem', fontFamily: 'var(--font-serif)', margin: 0, fontWeight: 600 }}>
                  AI 备考诊断与弱项强化规划
                </h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  基于五维雷达薄弱考点、错题高频陷阱与遗忘曲线的个性化学习建议
                </div>
              </div>
            </div>

            <motion.button
              className="btn btn-primary"
              onClick={handleGenerateReport}
              disabled={loadingReport}
              whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.16, ease: EASE } } : undefined}
              whileTap={!shouldReduceMotion ? { scale: 0.98 } : undefined}
              style={{ borderRadius: 'var(--radius-pill)', fontSize: '0.82rem' }}
            >
              {loadingReport ? (
                <><Loader2 size={13} className="animate-spin" /> <span>正在分析全维数据...</span></>
              ) : (
                <><Sparkles size={13} /> <span>生成 AI 备考诊断报告</span></>
              )}
            </motion.button>
          </div>

          {errorReport && (
            <div style={{ color: 'var(--accent-terracotta)', fontSize: '0.84rem', margin: '0.75rem 0', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <AlertCircle size={14} /> {errorReport}
            </div>
          )}

          {report ? (
            <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '1.35rem', borderRadius: 'var(--radius-sm)', marginTop: '0.8rem', whiteSpace: 'pre-wrap', lineHeight: '1.8', fontSize: '0.92rem', border: '1px solid var(--border-hairline)' }}>
              {report}
            </div>
          ) : (
            <div style={{ backgroundColor: 'var(--bg-subtle)', padding: '1.35rem', borderRadius: 'var(--radius-sm)', marginTop: '0.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.84rem', border: '1px solid var(--border-hairline)' }}>
              {isEn ? 'Synthesizes five-domain radar metrics, mistakes notebook, and exam history into a structured study diagnosis.' : '基于五维考点雷达、错题攻坚本与模考轨迹生成结构化冲刺诊断。'}
            </div>
          )}
        </motion.div>

        {/* Reset Progress */}
        <div style={{ textAlign: 'center', borderTop: '1px solid var(--border-hairline)', paddingTop: '1.5rem' }}>
          <motion.button
            className="btn btn-outline"
            onClick={() => { if (window.confirm(t ? t('dashboard.clearConfirm', '确认重置所有研读进度与模考记录？') : 'Reset all study records?')) resetProgress(); }}
            style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', borderRadius: 'var(--radius-pill)' }}
            whileHover={canHover && !shouldReduceMotion ? { scale: 1.02, y: -1, transition: { duration: 0.16, ease: EASE } } : undefined}
            whileTap={!shouldReduceMotion ? { scale: 0.98 } : undefined}
          >
            <RotateCcw size={13} /> {t ? t('dashboard.clearProgress', '重置所有研读与测验记录') : '重置所有研读与测验记录'}
          </motion.button>
        </div>
    </motion.div>
  );
}
