import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from '../context/AuthContext';
import HomePage from '../pages/public/HomePage';
import SimplePage from '../pages/public/SimplePage';
import ExplorePage from '../pages/public/ExplorePage';
import SignInPage from '../pages/public/SignInPage';
import LibraryPage from '../pages/workspace/LibraryPage';
import FeedbackPage from '../pages/workspace/FeedbackPage';
import ProfilePage from '../pages/workspace/ProfilePage';
import NotFoundPage from '../pages/workspace/NotFoundPage';
import CircuitPage from '../pages/circuits/CircuitPage';
import CircuitBuilderPage from '../pages/circuits/CircuitBuilderPage';

function LegacyCircuitRedirect() {
  const { circuitId } = useParams();
  return <Navigate to={`/app/circuit/${circuitId}`} replace />;
}

function ProtectedAppRoute({ children }) {
  const { user, loading, authConfigured } = useAuth();
  if (loading && authConfigured) {
    return (
      <main className="workspace-content" role="status" aria-live="polite">
        <p>Loading student session…</p>
      </main>
    );
  }
  if (authConfigured && !user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function AppRoutes() {
  return (
    <AuthProvider>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<SimplePage type="about" />} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/login" element={<SignInPage />} />

        {/* Consolidated redirects for removed redundant public pages */}
        <Route path="/features" element={<Navigate to="/about" replace />} />
        <Route path="/how-it-works" element={<Navigate to="/about" replace />} />

        {/* Main application routes */}
        <Route path="/app" element={<Navigate to="/app/circuits" replace />} />
        <Route path="/app/dashboard" element={<Navigate to="/app/circuits" replace />} />
        <Route
          path="/app/circuits"
          element={
            <ProtectedAppRoute>
              <LibraryPage />
            </ProtectedAppRoute>
          }
        />
        <Route
          path="/app/circuits/:category"
          element={
            <ProtectedAppRoute>
              <LibraryPage />
            </ProtectedAppRoute>
          }
        />
        <Route
          path="/app/builder"
          element={
            <ProtectedAppRoute>
              <CircuitBuilderPage />
            </ProtectedAppRoute>
          }
        />
        <Route
          path="/app/circuit/:circuitId"
          element={
            <ProtectedAppRoute>
              <CircuitPage />
            </ProtectedAppRoute>
          }
        />
        <Route
          path="/app/feedback"
          element={
            <ProtectedAppRoute>
              <FeedbackPage />
            </ProtectedAppRoute>
          }
        />
        <Route
          path="/app/profile"
          element={
            <ProtectedAppRoute>
              <ProfilePage />
            </ProtectedAppRoute>
          }
        />

        {/* Legacy /workspace/* redirects */}
        <Route path="/workspace" element={<Navigate to="/app/circuits" replace />} />
        <Route path="/workspace/dashboard" element={<Navigate to="/app/circuits" replace />} />
        <Route path="/workspace/circuits" element={<Navigate to="/app/circuits" replace />} />
        <Route path="/workspace/feedback" element={<Navigate to="/app/feedback" replace />} />
        <Route path="/workspace/circuits/:circuitId" element={<LegacyCircuitRedirect />} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AuthProvider>
  );
}
