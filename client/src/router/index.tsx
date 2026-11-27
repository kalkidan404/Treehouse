import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { LoadingState } from '../components/common/LoadingState';
import { RequireAuth } from './RequireAuth';
import { RequireAdmin } from './RequireAdmin';
import { ROUTES } from '../constants';

// Auth pages — small, load eagerly via import
import LoginPage          from '../pages/auth/LoginPage';
import RegisterPage       from '../pages/auth/RegisterPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage  from '../pages/auth/ResetPasswordPage';
import NotFoundPage       from '../pages/NotFoundPage';

// All other pages — lazy loaded
const HomePage            = lazy(() => import('../pages/home/HomePage'));
const ExplorePage         = lazy(() => import('../pages/explore/ExplorePage'));
const ListingDetailPage   = lazy(() => import('../pages/listings/ListingDetailPage'));
const ListingFormPage     = lazy(() => import('../pages/listings/ListingFormPage'));
const MyShelfPage         = lazy(() => import('../pages/shelf/MyShelfPage'));
const ProfilePage         = lazy(() => import('../pages/profile/ProfilePage'));
const CommunityPage       = lazy(() => import('../pages/community/CommunityPage'));
const ClubsPage           = lazy(() => import('../pages/clubs/ClubsPage'));
const ClubPage            = lazy(() => import('../pages/clubs/ClubPage'));
const ClubSpacePage       = lazy(() => import('../pages/clubs/ClubSpacePage'));
const ClubFormPage        = lazy(() => import('../pages/clubs/ClubFormPage'));
const ClubSettingsPage    = lazy(() => import('../pages/clubs/ClubSettingsPage'));
const ClubRequestsPage   = lazy(() => import('../pages/clubs/ClubRequestsPage'));
const RequestsPage        = lazy(() => import('../pages/requests/RequestsPage'));
const MessagesPage        = lazy(() => import('../pages/messages/MessagesPage'));
const NotificationsPage   = lazy(() => import('../pages/notifications/NotificationsPage'));
const SettingsPage        = lazy(() => import('../pages/settings/SettingsPage'));
const AdminReportsPage    = lazy(() => import('../pages/admin/AdminReportsPage'));

function PageShell({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingState />}>{children}</Suspense>;
}

export function AppRouter() {
  return (
    <Routes>
      {/* Public */}
      <Route path={ROUTES.HOME}             element={<PageShell><HomePage /></PageShell>} />
      <Route path={ROUTES.EXPLORE}          element={<PageShell><ExplorePage /></PageShell>} />
      <Route path="/books/:id"              element={<PageShell><ListingDetailPage /></PageShell>} />
      <Route path={ROUTES.COMMUNITY}        element={<PageShell><CommunityPage /></PageShell>} />
      <Route path="/u/:username"            element={<PageShell><ProfilePage /></PageShell>} />
      <Route path={ROUTES.CLUBS}            element={<PageShell><ClubsPage /></PageShell>} />
      <Route path="/clubs/invitations/:invitationId" element={<RequireAuth><PageShell><ClubPage /></PageShell></RequireAuth>} />
      <Route path="/clubs/:id"              element={<PageShell><ClubPage /></PageShell>} />

      {/* Auth */}
      <Route path={ROUTES.LOGIN}            element={<LoginPage />} />
      <Route path={ROUTES.REGISTER}         element={<RegisterPage />} />
      <Route path={ROUTES.FORGOT_PASSWORD}  element={<ForgotPasswordPage />} />
      <Route path={ROUTES.RESET_PASSWORD}   element={<ResetPasswordPage />} />

      {/* Protected */}
      <Route path={ROUTES.SHELF}            element={<RequireAuth><PageShell><MyShelfPage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.SHELF_NEW}        element={<RequireAuth><PageShell><ListingFormPage /></PageShell></RequireAuth>} />
      <Route path="/shelf/:id/edit"         element={<RequireAuth><PageShell><ListingFormPage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.CLUBS_NEW}        element={<RequireAuth><PageShell><ClubFormPage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.CLUB_REQUESTS}     element={<RequireAuth><PageShell><ClubRequestsPage /></PageShell></RequireAuth>} />
      <Route path="/clubs/:id/settings"     element={<RequireAuth><PageShell><ClubSettingsPage /></PageShell></RequireAuth>} />
      <Route path="/clubs/:id/space"        element={<RequireAuth><PageShell><ClubSpacePage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.REQUESTS}         element={<RequireAuth><PageShell><RequestsPage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.MESSAGES}         element={<RequireAuth><PageShell><MessagesPage /></PageShell></RequireAuth>} />
      <Route path="/messages/:conversationId" element={<RequireAuth><PageShell><MessagesPage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.NOTIFICATIONS}    element={<RequireAuth><PageShell><NotificationsPage /></PageShell></RequireAuth>} />
      <Route path={ROUTES.SETTINGS}         element={<RequireAuth><PageShell><SettingsPage /></PageShell></RequireAuth>} />

      {/* Admin */}
      <Route path={ROUTES.ADMIN_REPORTS}    element={<RequireAdmin><PageShell><AdminReportsPage /></PageShell></RequireAdmin>} />

      {/* 404 */}
      <Route path="*"                       element={<NotFoundPage />} />
    </Routes>
  );
}
