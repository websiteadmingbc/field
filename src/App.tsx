import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppProvider } from './context/AppContext'
import { AuthProvider } from './context/AuthContext'
import { LocaleProvider } from './context/LocaleContext'
import { MessagingProvider } from './context/MessagingContext'
import { PresenceProvider } from './context/PresenceContext'
import { ThemeProvider } from './context/ThemeContext'
import { RequireAdmin } from './components/auth/RequireAdmin'
import { RequireAuth } from './components/auth/RequireAuth'
import { RequireCrm } from './components/auth/RequireCrm'
import { AppShell } from './components/layout/AppShell'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { DashboardPage } from './pages/DashboardPage'
import { DailyLogPage } from './pages/DailyLogPage'
import { HomeRedirect } from './pages/HomeRedirect'
import { JobDetailPage } from './pages/JobDetailPage'
import { JobsPage } from './pages/JobsPage'
import { LoginPage } from './pages/LoginPage'
import { MessagesPage } from './pages/MessagesPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PhotosPage } from './pages/PhotosPage'
import { HelpPage } from './pages/HelpPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { CustomersPage } from './pages/CustomersPage'
import { CrmLeadPage } from './pages/CrmLeadPage'
import { CrmPage } from './pages/CrmPage'
import { TeamPage } from './pages/TeamPage'
import { AdminAskFieldPage } from './pages/admin/AdminAskFieldPage'
import { AdminBillingPage } from './pages/admin/AdminBillingPage'
import { AdminEstimateFormPage } from './pages/admin/AdminEstimateFormPage'
import { AdminInvoiceFormPage } from './pages/admin/AdminInvoiceFormPage'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminPersonnelDetailPage } from './pages/admin/AdminPersonnelDetailPage'
import { AdminPersonnelFormPage } from './pages/admin/AdminPersonnelFormPage'
import { AdminPersonnelPage } from './pages/admin/AdminPersonnelPage'
import { AdminProjectFormPage } from './pages/admin/AdminProjectFormPage'
import { AdminProjectsPage } from './pages/admin/AdminProjectsPage'
import { AdminRolesPage } from './pages/admin/AdminRolesPage'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <LocaleProvider>
          <AppProvider>
            <PresenceProvider>
              <MessagingProvider>
                <BrowserRouter>
                  <Routes>
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/auth/callback" element={<AuthCallbackPage />} />

                    <Route element={<RequireAuth />}>
                      <Route element={<AppShell />}>
                        <Route index element={<HomeRedirect />} />
                        <Route path="dashboard" element={<DashboardPage />} />
                        <Route path="jobs" element={<JobsPage />} />
                        <Route path="jobs/:jobId" element={<JobDetailPage />} />
                        <Route path="log" element={<DailyLogPage />} />
                        <Route path="photos" element={<PhotosPage />} />
                        <Route path="team" element={<TeamPage />} />
                        <Route path="messages" element={<MessagesPage />} />
                        <Route path="customers" element={<CustomersPage />} />
                        <Route path="crm" element={<RequireCrm />}>
                          <Route index element={<CrmPage />} />
                          <Route path="leads/:leadId" element={<CrmLeadPage />} />
                          <Route path="jobs/:jobId" element={<CrmLeadPage />} />
                        </Route>
                        <Route path="notifications" element={<NotificationsPage />} />
                        <Route path="help" element={<HelpPage />} />
                        <Route path="privacy" element={<PrivacyPage />} />

                        <Route path="admin" element={<RequireAdmin />}>
                          <Route element={<AdminLayout />}>
                            <Route index element={<Navigate to="people" replace />} />
                            <Route path="people" element={<AdminPersonnelPage />} />
                            <Route path="people/new" element={<AdminPersonnelFormPage />} />
                            <Route path="people/:personnelId" element={<AdminPersonnelDetailPage />} />
                            <Route path="people/:personnelId/edit" element={<AdminPersonnelFormPage />} />
                            <Route path="roles" element={<AdminRolesPage />} />
                            <Route path="projects" element={<AdminProjectsPage />} />
                            <Route path="projects/new" element={<AdminProjectFormPage />} />
                            <Route path="projects/:projectId" element={<AdminProjectFormPage />} />
                            <Route path="billing" element={<AdminBillingPage />} />
                            <Route path="billing/estimates/new" element={<AdminEstimateFormPage />} />
                            <Route path="billing/estimates/:estimateId" element={<AdminEstimateFormPage />} />
                            <Route path="billing/invoices/new" element={<AdminInvoiceFormPage />} />
                            <Route path="billing/invoices/:invoiceId" element={<AdminInvoiceFormPage />} />
                            <Route path="ask-field" element={<AdminAskFieldPage />} />
                          </Route>
                        </Route>

                        <Route path="*" element={<Navigate to="/" replace />} />
                      </Route>
                    </Route>
                  </Routes>
                </BrowserRouter>
              </MessagingProvider>
            </PresenceProvider>
          </AppProvider>
        </LocaleProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
