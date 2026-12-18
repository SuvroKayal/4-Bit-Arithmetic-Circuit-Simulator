import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import HomePage from '../pages/public/HomePage';
import SimplePage from '../pages/public/SimplePage';
import ExplorePage from '../pages/public/ExplorePage';
import LibraryPage from '../pages/workspace/LibraryPage';
import FeedbackPage from '../pages/workspace/FeedbackPage';
import NotFoundPage from '../pages/workspace/NotFoundPage';
import CircuitPage from '../pages/circuits/CircuitPage';

function LegacyCircuitRedirect() {
  const { circuitId } = useParams();
  return <Navigate to={`/app/circuit/${circuitId}`} replace />;
}

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<HomePage />} />
      <Route path="/about" element={<SimplePage type="about" />} />
      <Route path="/explore" element={<ExplorePage />} />

      {/* Consolidated redirects for removed redundant public pages */}
      <Route path="/features" element={<Navigate to="/about" replace />} />
      <Route path="/how-it-works" element={<Navigate to="/about" replace />} />

      {/* Main application routes — primary entry opens Circuit Library directly */}
      <Route path="/app" element={<Navigate to="/app/circuits" replace />} />
      <Route path="/app/dashboard" element={<Navigate to="/app/circuits" replace />} />
      <Route path="/app/circuits" element={<LibraryPage />} />
      <Route path="/app/circuits/:category" element={<LibraryPage />} />
      <Route path="/app/circuit/:circuitId" element={<CircuitPage />} />
      <Route path="/app/feedback" element={<FeedbackPage />} />

      {/* Legacy /workspace/* redirects */}
      <Route path="/workspace" element={<Navigate to="/app/circuits" replace />} />
      <Route path="/workspace/dashboard" element={<Navigate to="/app/circuits" replace />} />
      <Route path="/workspace/circuits" element={<Navigate to="/app/circuits" replace />} />
      <Route path="/workspace/feedback" element={<Navigate to="/app/feedback" replace />} />
      <Route path="/workspace/circuits/:circuitId" element={<LegacyCircuitRedirect />} />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
