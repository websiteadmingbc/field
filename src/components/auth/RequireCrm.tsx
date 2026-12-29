import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { canAccessCrm } from '../../types/auth'

export function RequireCrm() {
  const { session, profile, ready, configured } = useAuth()

  if (configured && !ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-ink-muted">
        Checking access…
      </div>
    )
  }

  if (configured && (!session || !canAccessCrm(profile?.app_role))) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
