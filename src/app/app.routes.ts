import { Routes } from '@angular/router';
import { operatorConsoleMatch } from './core/operator-console.guard';
import { listingsGuard } from './core/listings.guard';
import { routeAccessGuard } from './core/route-access.guard';
import { adminLandingGuard } from './core/admin-landing.guard';
import { adminSessionGuard } from './core/admin-session.guard';
import { onPlatformSite, onWorkspaceSite } from './core/site-route.guard';

export const routes: Routes = [
  // A workspace's site answers at /s/<slug> and keeps the template it has; the root is the platform's own page.
  { path: '', canMatch: [onWorkspaceSite], loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage), title: 'Enhance' },
  { path: '', canMatch: [onPlatformSite], loadComponent: () => import('./pages/platform-home/platform-home.page').then(m => m.PlatformHomePage) },
  { path: 'properties', loadComponent: () => import('./pages/properties/properties.page').then(m => m.PropertiesPage), title: 'Properties' },
  { path: 'properties/:slug', loadComponent: () => import('./pages/property-detail/property-detail.page').then(m => m.PropertyDetailPage), title: 'Property' },
  { path: 'projects', loadComponent: () => import('./pages/projects/projects.page').then(m => m.ProjectsPage), title: 'Projects' },
  { path: 'projects/:slug', loadComponent: () => import('./pages/project-detail/project-detail.page').then(m => m.ProjectDetailPage), title: 'Project' },
  { path: 'offering', loadComponent: () => import('./pages/offering/offering.page').then(m => m.OfferingPage), title: 'What we offer' },
  { path: 'assistant', loadComponent: () => import('./pages/assistant/assistant.page').then(m => m.AssistantPage), title: 'Find a home' },
  { path: 'contact', loadComponent: () => import('./pages/contact/contact.page').then(m => m.ContactPage), title: 'Contact' },
  { path: 'sales', loadComponent: () => import('./pages/sales/sales.page').then(m => m.SalesPage), title: 'Sales desk' },
  { path: 'signup', loadComponent: () => import('./pages/signup/signup.page').then(m => m.SignupPage), title: 'Create a workspace' },
  { path: 'admin/login', loadComponent: () => import('./pages/admin-login/admin-login.page').then(m => m.AdminLoginPage), title: 'Admin sign in' },
  // Getting back in: the request form, and the page the emailed link opens. Both are public, and both are outside
  // the back-office frame because nobody is signed in yet.
  { path: 'forgot-password', loadComponent: () => import('./pages/forgot-password/forgot-password.page').then(m => m.ForgotPasswordPage), title: 'Forgot password' },
  { path: 'reset-password', loadComponent: () => import('./pages/reset-password/reset-password.page').then(m => m.ResetPasswordPage), title: 'Choose a new password' },
  // The print view sits outside the back-office frame on purpose: what the browser prints is the paper, not the frame.
  { path: 'admin/contracts/:id/print', loadComponent: () => import('./pages/contract-print/contract-print.page').then(m => m.ContractPrintPage), title: 'Contract' },
  // The platform operator's screens, in their own frame. Matched first: canMatch answers for the operator and lets
  // everyone else fall through to the workspace console below, so the two frames never share a rail.
  {
    path: 'admin',
    canMatch: [operatorConsoleMatch],
    loadComponent: () => import('./shared/nx-operator-shell/nx-operator-shell').then(m => m.NxOperatorShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'platform' },
      {
        path: 'platform',
        loadComponent: () => import('./pages/admin-platform/admin-platform.page').then(m => m.AdminPlatformPage),
        title: 'Platform'
      },
      // The platform's own front page, block by block. It belongs to the operator because the page it edits is the
      // platform's, not a customer's.
      {
        path: 'platform/page',
        loadComponent: () => import('./pages/admin-platform-page-editor/admin-platform-page-editor.page').then(m => m.AdminPlatformPageEditorPage),
        title: 'Front page'
      },
      {
        path: 'companies',
        loadComponent: () => import('./pages/admin-companies/admin-companies.page').then(m => m.AdminCompaniesPage),
        title: 'Workspaces'
      }
    ]
  },
  {
    path: 'admin',
    // The frame answers for the session once, for every address inside it, instead of leaving each screen to
    // remember: a signed-out visitor is sent to the sign-in page before any of the console is drawn.
    canActivate: [adminSessionGuard],
    loadComponent: () => import('./shared/nx-admin-shell/nx-admin-shell').then(m => m.NxAdminShell),
    children: [
      // Signing in lands here. Which screen that is belongs to the person, so it is answered rather than fixed:
      // the platform owner opens on his companies, everyone else on their dashboard.
      { path: '', pathMatch: 'full', canActivate: [adminLandingGuard], children: [] },
      { path: 'dashboard', loadComponent: () => import('./pages/admin-dashboard/admin-dashboard.page').then(m => m.AdminDashboardPage), title: 'Dashboard' },
      { path: 'account', loadComponent: () => import('./pages/admin-account/admin-account.page').then(m => m.AdminAccountPage), title: 'Your account' },
      // The legacy console holds People, Projects, Media and Privileges, and an Editor reached it and was refused panel
      // by panel with nothing said on screen - a door that opens onto a wall. The guard is the widest screen inside it
      // that an Editor is refused: it closes the door to them, and leaves it open for a Manager who uses those panels.
      { path: 'backoffice', canActivate: [routeAccessGuard('/api/admin/leads')], loadComponent: () => import('./pages/admin-backoffice/admin-backoffice.page').then(m => m.AdminBackofficePage), title: 'Back office' },
      { path: 'appointments', loadComponent: () => import('./pages/admin-appointments/admin-appointments.page').then(m => m.AdminAppointmentsPage), title: 'Calendar' },
      { path: 'campaigns', canActivate: [routeAccessGuard('/api/admin/campaigns')], loadComponent: () => import('./pages/admin-campaigns/admin-campaigns.page').then(m => m.AdminCampaignsPage), title: 'Campaigns' },
      { path: 'reports', canActivate: [routeAccessGuard('/api/admin/reports/schedule')], loadComponent: () => import('./pages/admin-reports/admin-reports.page').then(m => m.AdminReportsPage), title: 'Scheduled reports' },
      { path: 'deleted', canActivate: [routeAccessGuard('/api/admin/deleted')], loadComponent: () => import('./pages/admin-deleted/admin-deleted.page').then(m => m.AdminDeletedPage), title: 'Deleted records' },
      { path: 'teams', canActivate: [routeAccessGuard('/api/admin/teams')], loadComponent: () => import('./pages/admin-teams/admin-teams.page').then(m => m.AdminTeamsPage), title: 'Teams' },
      { path: 'contracts', canActivate: [routeAccessGuard('/api/admin/contracts')], loadComponent: () => import('./pages/admin-contracts/admin-contracts.page').then(m => m.AdminContractsPage), title: 'Contracts' },
      { path: 'contracts/new', canActivate: [routeAccessGuard('/api/admin/contracts', '/api/admin/properties')], loadComponent: () => import('./pages/admin-contract-editor/admin-contract-editor.page').then(m => m.AdminContractEditorPage), title: 'New contract' },
      { path: 'contracts/:id', canActivate: [routeAccessGuard('/api/admin/contracts')], loadComponent: () => import('./pages/admin-contract-editor/admin-contract-editor.page').then(m => m.AdminContractEditorPage), title: 'Contract' },
      { path: 'contract-template', canActivate: [routeAccessGuard('/api/admin/contracts/template')], loadComponent: () => import('./pages/admin-contract-template/admin-contract-template.page').then(m => m.AdminContractTemplatePage), title: 'Contract wording' },
      { path: 'properties', canActivate: [listingsGuard], loadComponent: () => import('./pages/admin-properties/admin-properties.page').then(m => m.AdminPropertiesPage), title: 'Properties' },
      { path: 'properties/new', canActivate: [listingsGuard], loadComponent: () => import('./pages/admin-property-editor/admin-property-editor.page').then(m => m.AdminPropertyEditorPage), title: 'New unit' },
      { path: 'properties/:id', canActivate: [listingsGuard], loadComponent: () => import('./pages/admin-property-editor/admin-property-editor.page').then(m => m.AdminPropertyEditorPage), title: 'Edit unit' },
      { path: 'hero', canActivate: [routeAccessGuard('/api/admin/content/hero')], loadComponent: () => import('./pages/admin-hero/admin-hero.page').then(m => m.AdminHeroPage), title: 'Hero' },
      { path: 'settings', canActivate: [routeAccessGuard('/api/admin/content/settings')], loadComponent: () => import('./pages/admin-settings/admin-settings.page').then(m => m.AdminSettingsPage), title: 'Site details' },
      { path: 'menu', canActivate: [routeAccessGuard('/api/admin/content/nav')], loadComponent: () => import('./pages/admin-navigation/admin-navigation.page').then(m => m.AdminNavigationPage), title: 'Menu' },
      { path: 'strings', canActivate: [routeAccessGuard('/api/admin/content/translations')], loadComponent: () => import('./pages/admin-strings/admin-strings.page').then(m => m.AdminStringsPage), title: 'Interface text' },
    ]
  },
  { path: '**', redirectTo: '' }
];
