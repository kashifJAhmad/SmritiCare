import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider";
import { AppShell } from "./components/AppShell";
import { FullPageLoading } from "./components/States";
import { AssistantPage } from "./pages/AssistantPage";
import { AuthPage } from "./pages/AuthPage";
import { CaregiverPage } from "./pages/CaregiverPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LandingPage } from "./pages/LandingPage";
import { LocationPage } from "./pages/LocationPage";
import { MemoriesPage } from "./pages/MemoriesPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { ProfilePage } from "./pages/ProfilePage";
import { RemindersPage } from "./pages/RemindersPage";
import { SettingsPage } from "./pages/SettingsPage";

function ProtectedLayout() {
  const { user, token, ready } = useAuth();
  const location = useLocation();

  if (!ready) return <FullPageLoading label="Checking your secure session…" />;
  if (!user || !token) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return <AppShell><Outlet /></AppShell>;
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { user, token, ready } = useAuth();
  if (!ready) return <FullPageLoading label="Checking your secure session…" />;
  if (user && token) return <Navigate to="/app" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<PublicOnly><AuthPage mode="login" /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><AuthPage mode="register" /></PublicOnly>} />
      <Route path="/app" element={<ProtectedLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="memories" element={<MemoriesPage />} />
        <Route path="reminders" element={<RemindersPage />} />
        <Route path="caregiver" element={<CaregiverPage />} />
        <Route path="location" element={<LocationPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="/dashboard" element={<Navigate to="/app" replace />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
