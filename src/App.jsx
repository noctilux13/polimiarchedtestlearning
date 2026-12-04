import React, { Suspense, lazy } from 'react';
import { HashRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import Navbar from './components/Navbar';
import MouseSpotlight from './components/MouseSpotlight';
import Home from './pages/Home';

const GlobalExplorer = lazy(() => import('./pages/GlobalExplorer'));
const Timeline = lazy(() => import('./pages/Timeline'));
const MovementDetail = lazy(() => import('./pages/MovementDetail'));
const ArtistDetail = lazy(() => import('./pages/ArtistDetail'));
const ArtworkDetail = lazy(() => import('./pages/ArtworkDetail'));
const Quiz = lazy(() => import('./pages/Quiz'));
const Flashcards = lazy(() => import('./pages/Flashcards'));
const ExamSimulator = lazy(() => import('./pages/ExamSimulator'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const AIFloatingAssistant = lazy(() => import('./components/AIFloatingAssistant'));

const ROUTE_TRANSITION = { duration: 0.18, ease: [0.23, 1, 0.32, 1] };

function RouteFallback() {
  return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '40vh' }}>
      <div
        className="animate-spin"
        style={{
          width: '24px',
          height: '24px',
          borderRadius: '50%',
          border: '2px solid var(--border-subtle)',
          borderTopColor: 'var(--accent-blue)'
        }}
      />
    </div>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }
      return (
        <div style={{ padding: '4rem 1.5rem', textAlign: 'center' }}>
          <div className="card" style={{ maxWidth: '560px', margin: '0 auto', padding: '2rem' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', marginBottom: '0.75rem' }}>页面渲染出现异常</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '1.25rem' }}>
              {this.state.error?.message || '组件在加载或运行时发生错误'}
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => { this.setState({ hasError: false, error: null }); window.location.hash = '#/'; }}
              >
                返回首页
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => window.location.reload()}
              >
                重新加载页面
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const location = useLocation();
  const isExplorer = location.pathname === '/explorer';

  return (
    <div className="app" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      
      <MouseSpotlight disabled={isExplorer}>
        <main className={`container ${isExplorer ? 'container-explorer' : ''}`} style={{ flex: 1, width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
          <ErrorBoundary>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={ROUTE_TRANSITION}
                style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, width: '100%' }}
              >
                <Suspense fallback={<RouteFallback />}>
                  <Routes location={location}>
                    <Route path="/" element={<Home />} />
                    <Route path="/explorer" element={<GlobalExplorer />} />
                    <Route path="/timeline" element={<Timeline />} />
                    <Route path="/movement/:id" element={<MovementDetail />} />
                    <Route path="/artist/:movementId/:id" element={<ArtistDetail />} />
                    <Route path="/artwork/:movementId/:artistId/:id" element={<ArtworkDetail />} />
                    <Route path="/quiz" element={<Quiz />} />
                    <Route path="/flashcards" element={<Flashcards />} />
                    <Route path="/simulator" element={<ExamSimulator />} />
                    <Route path="/exam" element={<ExamSimulator />} />
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/settings" element={<SettingsPage />} />
                  </Routes>
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </ErrorBoundary>
        </main>
      </MouseSpotlight>

      {/* Global AI Floating Assistant */}
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <AIFloatingAssistant />
        </Suspense>
      </ErrorBoundary>

      <footer style={{ borderTop: '1px solid var(--border-color)', padding: '2rem 0', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
        <div className="container" style={{ padding: 0 }}>
          西方现当代艺术史与欧洲经典建筑史研习平台
        </div>
      </footer>
    </div>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <Router>
          <AppContent />
        </Router>
      </AppProvider>
    </MotionConfig>
  );
}

export default App;
