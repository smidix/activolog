import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './lib/auth';
import { Shell, TabLayout } from './components/Layout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Today from './pages/Today';
import Mat from './pages/Mat';
const AddFood = lazy(() => import('./pages/AddFood'));
const Gym = lazy(() => import('./pages/Gym'));
const GymStart = lazy(() => import('./pages/GymStart'));
const WorkoutSession = lazy(() => import('./pages/WorkoutSession'));
const RoutineEdit = lazy(() => import('./pages/RoutineEdit'));
const WorkoutDetail = lazy(() => import('./pages/WorkoutDetail'));
const Kropp = lazy(() => import('./pages/Kropp'));
const Settings = lazy(() => import('./pages/Settings'));
const Install = lazy(() => import('./pages/Install'));

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<Spinner />}>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/login" element={<Login />} />
            <Route path="/install" element={<Install />} />
            <Route element={<Protected><TabLayout /></Protected>}>
              <Route path="/" element={<Today />} />
              <Route path="/mat" element={<Mat />} />
              <Route path="/gym" element={<Gym />} />
              <Route path="/gym/:id" element={<WorkoutDetail />} />
              <Route path="/kropp" element={<Kropp />} />
              <Route path="/installningar" element={<Settings />} />
            </Route>
            <Route path="/mat/ny" element={<Protected><AddFood /></Protected>} />
            <Route path="/gym/start" element={<Protected><GymStart /></Protected>} />
            <Route path="/gym/pass" element={<Protected><WorkoutSession /></Protected>} />
            <Route path="/gym/rutin/ny" element={<Protected><RoutineEdit /></Protected>} />
            <Route path="/gym/rutin/:id" element={<Protected><RoutineEdit /></Protected>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
