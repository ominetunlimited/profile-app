import { lazy, Suspense, useEffect } from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useMatches, type RouteObject } from 'react-router-dom'
import { CommandPalette } from '@/shared/ui/CommandPalette'
import { AccountSwitcher } from '@/dev/AccountSwitcher'
import type { ReactElement } from 'react'
import { routeRegistry, type RouteEntry } from './routeRegistry'
import { preloadableLazy } from './preloadableLazy'
import { RequireAuthenticated, RequireIndividual, RequireOrganisation, RequireOwner, RequireStaff } from './guards'
import { FeatureShell } from '@/screens/shared/FeatureShell'
import { CVTemplatesRoute } from '@/screens/career/cv/CVTemplatesRoute'
import { NotFoundShell } from '@/screens/shared/NotFoundShell'
import { RootErrorBoundary } from '@/screens/shared/RootErrorBoundary'
import { PublicHero } from '@/screens/public/PublicHero'
import { AuthPage } from '@/screens/auth/AuthPage'
import { RequireInternalAccessGate } from './internalAccessGate'
import { ProfileLoader } from '@/shared/ui/profile/ProfileLoader'

const PortfolioTemplatesRoute = lazy(() => import('@/screens/career/portfolio/PortfolioTemplatesRoute').then((m) => ({ default: m.PortfolioTemplatesRoute })))
const AboutSolutions = preloadableLazy(() => import('@/screens/public/AboutSolutions').then((m) => m.AboutSolutions))
const HowItWorks = preloadableLazy(() => import('@/screens/public/HowItWorks').then((m) => m.HowItWorks))
const ExploreProfile = preloadableLazy(() => import('@/screens/public/ExploreProfile').then((m) => m.ExploreProfile))
const BlogNews = preloadableLazy(() => import('@/screens/public/BlogNews').then((m) => m.BlogNews))
const TrustCentre = preloadableLazy(() => import('@/screens/public/TrustCentre').then((m) => m.TrustCentre))
const HelpCentre = preloadableLazy(() => import('@/screens/public/HelpCentre').then((m) => m.HelpCentre))
const FaqLibrary = preloadableLazy(() => import('@/screens/public/FaqLibrary').then((m) => m.FaqLibrary))
const LegalDocumentPage = preloadableLazy(() => import('@/screens/public/legal/LegalDocumentPage').then((m) => m.LegalDocumentPage))
const ResetPasswordCallback = lazy(() => import('@/screens/auth/AccountRecoveryFlow').then((m) => ({ default: m.ResetPasswordCallback })))
const OnboardingPage = lazy(() => import('@/screens/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))
const HomePage = lazy(() => import('@/screens/home/HomePage').then((m) => ({ default: m.HomePage })))
const ProfilePage = lazy(() => import('@/screens/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const SettingsPage = lazy(() => import('@/screens/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const NotificationCentre = lazy(() => import('@/screens/notifications/NotificationCentre').then((m) => ({ default: m.NotificationCentre })))
const OpportunityHub = lazy(() => import('@/screens/opportunities/OpportunityHub').then((m) => ({ default: m.OpportunityHub })))
const MessagingCommunities = lazy(() => import('@/screens/messaging/MessagingCommunities').then((m) => ({ default: m.MessagingCommunities })))
const CommunityDetail = lazy(() => import('@/screens/communities/CommunityDetail').then((m) => ({ default: m.CommunityDetail })))
const DisputeAppeal = lazy(() => import('@/screens/disputes/DisputeAppeal').then((m) => ({ default: m.DisputeAppeal })))
const ReferencesPage = lazy(() => import('@/screens/references/ReferencesPage').then((m) => ({ default: m.ReferencesPage })))
const MePage = lazy(() => import('@/screens/home/MePage').then((m) => ({ default: m.MePage })))
const LearningPage = lazy(() => import('@/screens/learning/LearningPage').then((m) => ({ default: m.LearningPage })))
const CoverLetterPage = lazy(() => import('@/screens/career/coverletter/CoverLetterPage').then((m) => ({ default: m.CoverLetterPage })))
const AdvisorCreatorHub = lazy(() => import('@/screens/career/advisor/AdvisorCreatorHub').then((m) => ({ default: m.AdvisorCreatorHub })))
const CreatorMarketplace = lazy(() => import('@/screens/career/marketplace/CreatorMarketplace').then((m) => ({ default: m.CreatorMarketplace })))
const CreatorEarnings = lazy(() => import('@/screens/career/earnings/CreatorEarnings').then((m) => ({ default: m.CreatorEarnings })))
const OrganizationWorkspace = lazy(() => import('@/screens/orgworkspace/OrganizationWorkspace').then((m) => ({ default: m.OrganizationWorkspace })))
const InstitutionWorkspace = lazy(() => import('@/screens/orgworkspace/InstitutionWorkspace').then((m) => ({ default: m.InstitutionWorkspace })))
const GovernmentWorkspace = lazy(() => import('@/screens/orgworkspace/GovernmentWorkspace').then((m) => ({ default: m.GovernmentWorkspace })))
const VerificationReview = lazy(() => import('@/screens/orgworkspace/VerificationReview').then((m) => ({ default: m.VerificationReview })))
const CredentialSchemaBuilder = lazy(() => import('@/screens/orgworkspace/CredentialSchemaBuilder').then((m) => ({ default: m.CredentialSchemaBuilder })))
const InstitutionAnalytics = lazy(() => import('@/screens/orgworkspace/InstitutionAnalytics').then((m) => ({ default: m.InstitutionAnalytics })))
const GovernmentAnalytics = lazy(() => import('@/screens/orgworkspace/GovernmentAnalytics').then((m) => ({ default: m.GovernmentAnalytics })))
const EnterpriseIntegrations = lazy(() => import('@/screens/orgworkspace/EnterpriseIntegrations').then((m) => ({ default: m.EnterpriseIntegrations })))
const SavedPage = lazy(() => import('@/screens/more/SavedPage').then((m) => ({ default: m.SavedPage })))
const VerificationInbox = lazy(() => import('@/screens/orgworkspace/VerificationInbox').then((m) => ({ default: m.VerificationInbox })))
const WorkspacesPage = lazy(() => import('@/screens/orgworkspace/WorkspacesPage').then((m) => ({ default: m.WorkspacesPage })))
const RecruiterWorkflow = lazy(() => import('@/screens/orgworkspace/RecruiterWorkflow').then((m) => ({ default: m.RecruiterWorkflow })))
const StoreHub = lazy(() => import('@/screens/store/StoreHub').then((m) => ({ default: m.StoreHub })))
const OwnerContentConsole = lazy(() => import('@/screens/internal/OwnerContentConsole').then((m) => ({ default: m.OwnerContentConsole })))
const AdminManagement = lazy(() => import('@/screens/internal/AdminManagement').then((m) => ({ default: m.AdminManagement })))
const AdminLoginPage = lazy(() => import('@/screens/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })))
const AdminShell = lazy(() => import('@/screens/admin/AdminShell').then((m) => ({ default: m.AdminShell })))
const RequirePlatformAdmin = lazy(() => import('@/screens/admin/AdminShell').then((m) => ({ default: m.RequirePlatformAdmin })))
const AdminDashboard = lazy(() => import('@/screens/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })))
const AdminUsersRoles = lazy(() => import('@/screens/admin/AdminUsersRoles').then((m) => ({ default: m.AdminUsersRoles })))
const AdminCommunities = lazy(() => import('@/screens/admin/AdminCommunities').then((m) => ({ default: m.AdminCommunities })))
const AdminKyc = lazy(() => import('@/screens/admin/AdminKyc').then((m) => ({ default: m.AdminKyc })))
const AdminVerificationRequests = lazy(() => import('@/screens/admin/AdminVerificationRequests').then((m) => ({ default: m.AdminVerificationRequests })))
const AdminFeedback = lazy(() => import('@/screens/admin/AdminFeedback').then((m) => ({ default: m.AdminFeedback })))
const SharedPassportPage = lazy(() => import('@/screens/public/SharedPassportPage').then((m) => ({ default: m.SharedPassportPage })))
const AdminDisputes = lazy(() => import('@/screens/admin/AdminDisputes').then((m) => ({ default: m.AdminDisputes })))
const AdminMissionControl = lazy(() => import('@/screens/admin/AdminMissionControl').then((m) => ({ default: m.AdminMissionControl })))
const AdminAiDecisionLog = lazy(() => import('@/screens/admin/AdminAiDecisionLog').then((m) => ({ default: m.AdminAiDecisionLog })))
const AdminSettings = lazy(() => import('@/screens/admin/AdminSettings').then((m) => ({ default: m.AdminSettings })))
const AdminRouteIntegrity = lazy(() => import('@/screens/admin/AdminRouteIntegrity').then((m) => ({ default: m.AdminRouteIntegrity })))
const AdminDataRequests = lazy(() => import('@/screens/admin/AdminDataRequests').then((m) => ({ default: m.AdminDataRequests })))
const ConnectionsPage = lazy(() => import('@/screens/more/ConnectionsPage').then((m) => ({ default: m.ConnectionsPage })))
const RecordActivityPage = lazy(() => import('@/screens/more/RecordActivityPage').then((m) => ({ default: m.RecordActivityPage })))
const ActivityDetailPage = lazy(() => import('@/screens/home/ActivityDetailPage').then((m) => ({ default: m.ActivityDetailPage })))
const ToolDetailPage = lazy(() => import('@/screens/catalogue/ToolDetailPage').then((m) => ({ default: m.ToolDetailPage })))
const ProviderDetailPage = lazy(() => import('@/screens/catalogue/ProviderDetailPage').then((m) => ({ default: m.ProviderDetailPage })))
const JobDetailPage = lazy(() => import('@/screens/opportunities/JobDetailPage').then((m) => ({ default: m.JobDetailPage })))
const ApplyWithProfilePage = lazy(() => import('@/screens/opportunities/ApplyWithProfilePage').then((m) => ({ default: m.ApplyWithProfilePage })))
const ApplicationsPage = lazy(() => import('@/screens/opportunities/ApplicationsPage').then((m) => ({ default: m.ApplicationsPage })))
const AdsCentrePage = lazy(() => import('@/screens/ads/AdsCentrePage').then((m) => ({ default: m.AdsCentrePage })))
const CredentialHub = lazy(() => import('@/screens/more/CredentialHub').then((m) => ({ default: m.CredentialHub })))
const AnalyticsPage = lazy(() => import('@/screens/more/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })))
const CareerGrowthPage = lazy(() => import('@/screens/more/CareerGrowthPage').then((m) => ({ default: m.CareerGrowthPage })))
const GrowthJourneyPage = lazy(() => import('@/screens/more/GrowthJourneyPage').then((m) => ({ default: m.GrowthJourneyPage })))
const DirectConnectPage = lazy(() => import('@/screens/more/DirectConnectPage').then((m) => ({ default: m.DirectConnectPage })))
const OrgDirectConnect = lazy(() => import('@/screens/orgworkspace/OrgDirectConnect').then((m) => ({ default: m.OrgDirectConnect })))
const CollaborationHub = lazy(() => import('@/screens/more/CollaborationHub').then((m) => ({ default: m.CollaborationHub })))
const DeveloperPlatform = lazy(() => import('@/screens/more/DeveloperPlatform').then((m) => ({ default: m.DeveloperPlatform })))
const ApiCentre = lazy(() => import('@/screens/more/ApiCentre').then((m) => ({ default: m.ApiCentre })))
const FeedbackCentre = lazy(() => import('@/screens/more/FeedbackCentre').then((m) => ({ default: m.FeedbackCentre })))
const ReleaseNotes = lazy(() => import('@/screens/more/ReleaseNotes').then((m) => ({ default: m.ReleaseNotes })))
const SecurityCentre = lazy(() => import('@/screens/more/SecurityCentre').then((m) => ({ default: m.SecurityCentre })))
const TrustPassport = lazy(() => import('@/screens/trust/TrustPassport').then((m) => ({ default: m.TrustPassport })))

const LEGAL_PATHS = new Set([
  '/terms',
  '/privacy',
  '/cookies',
  '/identity-agreement',
  '/verification-consent',
  '/conduct',
  '/dpa',
  '/acceptable-use',
  '/copyright',
  '/community-guidelines',
  '/security-practices',
])

function elementFor(route: RouteEntry): ReactElement {
  // Screens with a real implementation so far.
  switch (route.path) {
    case '/':
      return <PublicHero />
    case '/about':
      return <AboutSolutions />
    case '/how-it-works':
      return <HowItWorks />
    case '/explore':
      return <ExploreProfile />
    case '/blog':
      return <BlogNews />
    case '/trust':
      return <TrustCentre />
    case '/help':
      return <HelpCentre />
    case '/help/faq':
      return <FaqLibrary />
    case '/auth':
      return <AuthPage />
    case '/auth/reset-password':
      return <ResetPasswordCallback />
    case '/onboarding':
      return (
        <RequireAuthenticated>
          <OnboardingPage />
        </RequireAuthenticated>
      )
    case '/references':
      return (
        <RequireAuthenticated>
          <ReferencesPage />
        </RequireAuthenticated>
      )
    case '/me':
      return (
        <RequireAuthenticated>
          <MePage />
        </RequireAuthenticated>
      )
    case '/home':
      return (
        <RequireAuthenticated>
          <HomePage />
        </RequireAuthenticated>
      )
    case '/profile':
      return <Navigate to="/profile/me" replace />
    case '/profile/:username':
      return (
        <RequireAuthenticated>
          <ProfilePage />
        </RequireAuthenticated>
      )
    case '/security':
      return (
        <RequireAuthenticated>
          <SecurityCentre />
        </RequireAuthenticated>
      )
    case '/settings':
      return (
        <RequireAuthenticated>
          <SettingsPage />
        </RequireAuthenticated>
      )
    case '/store':
      return (
        <RequireAuthenticated>
          <StoreHub />
        </RequireAuthenticated>
      )
    case '/notifications':
      return (
        <RequireAuthenticated>
          <NotificationCentre />
        </RequireAuthenticated>
      )
    case '/opportunities':
      return (
        <RequireAuthenticated>
          <OpportunityHub />
        </RequireAuthenticated>
      )
    case '/opportunity/students':
      return (
        <RequireAuthenticated>
          <OpportunityHub pinnedCluster="Students & Learners" title="Student Opportunity Hub" />
        </RequireAuthenticated>
      )
    case '/opportunity/graduates':
      return (
        <RequireAuthenticated>
          <OpportunityHub pinnedCluster="Graduates & Entry-Level" title="Graduate Launchpad" />
        </RequireAuthenticated>
      )
    case '/messages':
      return (
        <RequireAuthenticated>
          <MessagingCommunities initialTab="messages" />
        </RequireAuthenticated>
      )
    case '/communities':
      return (
        <RequireAuthenticated>
          <MessagingCommunities initialTab="communities" />
        </RequireAuthenticated>
      )
    case '/communities/:id':
      return (
        <RequireAuthenticated>
          <CommunityDetail />
        </RequireAuthenticated>
      )
    case '/disputes/:recordId':
      return (
        <RequireAuthenticated>
          <DisputeAppeal />
        </RequireAuthenticated>
      )
    case '/learn':
      return (
        <RequireAuthenticated>
          <LearningPage />
        </RequireAuthenticated>
      )
    case '/connections':
      return (
        <RequireAuthenticated>
          <ConnectionsPage />
        </RequireAuthenticated>
      )
    case '/record':
      return (
        <RequireAuthenticated>
          <RecordActivityPage />
        </RequireAuthenticated>
      )
    case '/activity/:id':
      return (
        <RequireAuthenticated>
          <ActivityDetailPage />
        </RequireAuthenticated>
      )
    case '/tool/:id':
      return (
        <RequireAuthenticated>
          <ToolDetailPage />
        </RequireAuthenticated>
      )
    case '/provider/:id':
      return (
        <RequireAuthenticated>
          <ProviderDetailPage />
        </RequireAuthenticated>
      )
    case '/job/:id':
      return (
        <RequireAuthenticated>
          <JobDetailPage />
        </RequireAuthenticated>
      )
    case '/apply/:jobId':
      return (
        <RequireIndividual>
          <ApplyWithProfilePage />
        </RequireIndividual>
      )
    case '/saved':
      return (
        <RequireAuthenticated>
          <SavedPage />
        </RequireAuthenticated>
      )
    case '/applications':
      return (
        <RequireIndividual>
          <ApplicationsPage />
        </RequireIndividual>
      )
    case '/ads':
      return (
        <RequireAuthenticated>
          <AdsCentrePage />
        </RequireAuthenticated>
      )
    case '/credentials':
      return (
        <RequireAuthenticated>
          <CredentialHub />
        </RequireAuthenticated>
      )
    case '/analytics':
      return (
        <RequireAuthenticated>
          <AnalyticsPage />
        </RequireAuthenticated>
      )
    case '/career-growth/journey':
      return (
        <RequireAuthenticated>
          <GrowthJourneyPage />
        </RequireAuthenticated>
      )
    case '/career-growth':
      return (
        <RequireAuthenticated>
          <CareerGrowthPage />
        </RequireAuthenticated>
      )
    case '/collaboration':
      return (
        <RequireAuthenticated>
          <CollaborationHub />
        </RequireAuthenticated>
      )
    case '/trust-passport':
      return (
        <RequireAuthenticated>
          <TrustPassport />
        </RequireAuthenticated>
      )
    case '/developer-platform':
      return <DeveloperPlatform />
    case '/api-centre':
      return <ApiCentre />
    case '/feedback':
      return <FeedbackCentre />
    case '/release-notes':
      return <ReleaseNotes />
    case '/internal/route-integrity':
      return <Navigate to="/admin/route-integrity" replace />
    case '/internal/dispute-review':
      return <Navigate to="/admin/disputes" replace />
    case '/mission-control':
      return <Navigate to="/admin/mission-control" replace />
    case '/internal/ai-decision-log':
      return <Navigate to="/admin/ai-decision-log" replace />
    case '/internal/content-console':
      return (
        <RequireStaff>
          <RequireInternalAccessGate>
            <OwnerContentConsole />
          </RequireInternalAccessGate>
        </RequireStaff>
      )
    case '/internal/admin-management':
      return (
        <RequireStaff>
          <RequireInternalAccessGate>
            <RequireOwner>
              <AdminManagement />
            </RequireOwner>
          </RequireInternalAccessGate>
        </RequireStaff>
      )
    // Real Admin Centre — its own auth surface and shell, routed explicitly
    // rather than through the generic gate switch below (RequirePlatformAdmin
    // checks a live platform_admins row, not any account/staffRole gate).
    case '/admin/login':
      return <AdminLoginPage />
    case '/admin':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminDashboard />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/users':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminUsersRoles />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    // These three bring their own chrome (VerificationReview uses the
    // consumer AppShell; OwnerContentConsole/MissionControl use InternalNav)
    // — not wrapped in AdminShell here to avoid double-nesting navigation.
    // A follow-up pass can rebuild them inside AdminShell's sidebar directly;
    // for now this just closes the access gap (real admin auth reaches them
    // in production, not only the dev-only staffRole path).
    case '/admin/verification':
      return (
        <RequirePlatformAdmin>
          <VerificationReview />
        </RequirePlatformAdmin>
      )
    case '/admin/content':
      return (
        <RequirePlatformAdmin>
          <OwnerContentConsole />
        </RequirePlatformAdmin>
      )
    case '/admin/verification-requests':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminVerificationRequests />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/disputes':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminDisputes />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/feedback':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminFeedback />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/passport/:id':
      return <SharedPassportPage />
    case '/admin/data-requests':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminDataRequests />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/kyc':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminKyc />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/communities':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminCommunities />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/mission-control':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminMissionControl />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/ai-decision-log':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminAiDecisionLog />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/settings':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminSettings />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    case '/admin/route-integrity':
      return (
        <RequirePlatformAdmin>
          <AdminShell>
            <AdminRouteIntegrity />
          </AdminShell>
        </RequirePlatformAdmin>
      )
    // Structural CV/Portfolio wall (§49.5) — routed explicitly, not via the
    // generic gate switch below, so the directory separation stays visible here.
    case '/career/cv/:template':
      return <CVTemplatesRoute />
    case '/career/portfolio/:template':
      return <PortfolioTemplatesRoute />
    case '/career/cover-letter':
      return <CoverLetterPage />
    case '/career/advisor':
      return (
        <RequireAuthenticated>
          <AdvisorCreatorHub />
        </RequireAuthenticated>
      )
    case '/career/marketplace':
      return (
        <RequireAuthenticated>
          <CreatorMarketplace />
        </RequireAuthenticated>
      )
    case '/career/earnings':
      return (
        <RequireAuthenticated>
          <CreatorEarnings />
        </RequireAuthenticated>
      )
    // /legal is the Handoff's tabbed Terms/Privacy/Cookies landing pattern —
    // each tab is now its own real route (§31), so /legal lands on the first.
    case '/legal':
      return <Navigate to="/terms" replace />

    // Phase 4 — Organisation / Institution / Government. Router-level
    // RequireOrganisation enforces the hub match declared in routeRegistry;
    // each component additionally enforces its own §10.5 "hub AND verified"
    // hard rule internally (HubAccessDenied) since that condition needs a
    // live check against account state, not just a route-declared hub.
    case '/org/:id/talent':
      return (
        <RequireOrganisation hub={['business_hub', 'community_hub']}>
          <OrganizationWorkspace />
        </RequireOrganisation>
      )
    case '/institution/:id':
      return (
        <RequireOrganisation hub="institutional_hub">
          <InstitutionWorkspace />
        </RequireOrganisation>
      )
    case '/institution/:id/schemas':
      return (
        <RequireOrganisation hub="institutional_hub">
          <CredentialSchemaBuilder />
        </RequireOrganisation>
      )
    case '/institution/:id/analytics':
      return (
        <RequireOrganisation hub="institutional_hub">
          <InstitutionAnalytics />
        </RequireOrganisation>
      )
    case '/government/:id':
      return (
        <RequireOrganisation hub="regulatory_console">
          <GovernmentWorkspace />
        </RequireOrganisation>
      )
    case '/government/:id/analytics':
      return (
        <RequireOrganisation hub="regulatory_console">
          <GovernmentAnalytics />
        </RequireOrganisation>
      )
    case '/org/:id/integrations':
      return (
        <RequireOrganisation>
          <EnterpriseIntegrations />
        </RequireOrganisation>
      )
    case '/verification-inbox':
      return <VerificationInbox />
    case '/workspaces':
      return <WorkspacesPage />
    case '/direct-connect':
      return (
        <RequireIndividual>
          <DirectConnectPage />
        </RequireIndividual>
      )
    case '/org/:id/direct-connect':
      return (
        <RequireOrganisation hub={['business_hub', 'community_hub']}>
          <OrgDirectConnect />
        </RequireOrganisation>
      )
    case '/org/:id/recruiter':
      return (
        <RequireOrganisation hub="business_hub">
          <RecruiterWorkflow />
        </RequireOrganisation>
      )
    case '/internal/verification-review':
      return (
        <RequireStaff>
          <RequireInternalAccessGate>
            <VerificationReview />
          </RequireInternalAccessGate>
        </RequireStaff>
      )
  }

  if (LEGAL_PATHS.has(route.path)) return <LegalDocumentPage path={route.path} />

  const shell = <FeatureShell route={route} />
  switch (route.gate.kind) {
    case 'public':
      return shell
    case 'authenticated':
      return <RequireAuthenticated>{shell}</RequireAuthenticated>
    case 'individual':
      return <RequireAuthenticated>{shell}</RequireAuthenticated>
    case 'organisation':
      return <RequireOrganisation hub={route.gate.hub}>{shell}</RequireOrganisation>
    case 'staff':
      return (
        <RequireStaff>
          <RequireInternalAccessGate>{shell}</RequireInternalAccessGate>
        </RequireStaff>
      )
    case 'platform_admin':
      // Every real '/admin/*' route has its own explicit case above and
      // never reaches here — this exists only so the switch stays exhaustive
      // if a future platform_admin route is registered without one.
      return (
        <RequirePlatformAdmin>
          <AdminShell>{shell}</AdminShell>
        </RequirePlatformAdmin>
      )
  }
}

/** §29 Windows App reference's Ctrl+K command palette needs `useNavigate`,
 * which requires living inside the router tree — a pathless root layout
 * route is the standard way to mount a persistent overlay alongside every
 * matched page without duplicating it per-route. */
/**
 * Every screen gets its own document title, so browser tabs, history, bookmarks, search results and screen readers can
 * tell pages apart (WCAG 2.4.2). The title comes from the route registry's screen name.
 */
export function documentTitle(pathname: string, screen?: string): string {
  if (pathname === '/') return 'PROFILE: Where work becomes credibility'
  if (!screen) return 'PROFILE'
  return screen.includes('PROFILE') ? screen : `${screen} · PROFILE`
}

function useDocumentTitle() {
  const matches = useMatches()
  const handle = [...matches].reverse().map((m) => m.handle as { title?: string } | undefined).find((h) => h?.title)
  const title = documentTitle(matches[matches.length - 1]?.pathname ?? '', handle?.title)
  useEffect(() => { document.title = title }, [title])
}

function RootLayout() {
  useDocumentTitle()
  return (
    <>
      <Suspense fallback={<div className="flex min-h-[60vh] items-center justify-center"><ProfileLoader /></div>}>
        <Outlet />
      </Suspense>
      <CommandPalette />
      {/* Security fix: this tool sets staffRole to 'owner'/'internal_staff'
       * with one click and was previously mounted unconditionally, meaning
       * anyone on the deployed production site could self-assign full
       * internal access. import.meta.env.DEV is statically replaced by Vite
       * at build time, so this is stripped from every production bundle,
       * not just hidden behind a runtime flag. */}
      {import.meta.env.DEV && <AccountSwitcher />}
    </>
  )
}

export const routeObjects: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      ...routeRegistry.map((route) => ({
        path: route.path,
        handle: { title: route.screen },
        element: elementFor(route),
        // §34.1 Resilience — a render-time throw on this route replaces only
        // this route's content, not the whole app (CommandPalette/
        // AccountSwitcher in RootLayout stay mounted since they're siblings
        // of <Outlet/>, one level up from where this error is caught).
        errorElement: <RootErrorBoundary />,
      })),
      // Backstop (§49.3) — an unregistered URL still hits a shell, never a
      // browser-level 404.
      { path: '*', element: <NotFoundShell /> },
    ],
  },
]

/** Loads the code for a public page before the first render, so pre-rendered HTML is never replaced by a spinner. */
export async function preloadRoute(pathname: string): Promise<void> {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (LEGAL_PATHS.has(path)) return LegalDocumentPage.preload()
  await ({
    '/about': AboutSolutions,
    '/how-it-works': HowItWorks,
    '/explore': ExploreProfile,
    '/blog': BlogNews,
    '/trust': TrustCentre,
    '/help': HelpCentre,
    '/help/faq': FaqLibrary,
  } as Record<string, { preload: () => Promise<void> }>)[path]?.preload()
}

let browserRouter: ReturnType<typeof createBrowserRouter> | null = null

/** The build-time renderer passes its own in-memory router; the browser one is created on first use. */
export function AppRouter({ router }: { router?: ReturnType<typeof createBrowserRouter> }) {
  return <RouterProvider router={router ?? (browserRouter ??= createBrowserRouter(routeObjects))} />
}
