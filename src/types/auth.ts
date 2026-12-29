import {
  ADMIN_CONSOLE_ROLES,
  ROLE_LABELS,
  USER_MANAGER_ROLES,
  type AppRole,
} from '../lib/rbac/matrix'
import type { CommunicationVisibility } from './index'

export type { AppRole }

export interface Profile {
  id: string
  full_name: string
  title: string | null
  phone: string | null
  email: string
  app_role: AppRole
  active: boolean
  created_at: string
  updated_at: string
}

/** @deprecated Prefer canAccessAdminConsole — kept for call sites that mean Owner/Admin only */
export function isAdminRole(role: AppRole | null | undefined): boolean {
  return role === 'admin'
}

/** Owner/Admin, GM, Ops — can open Operations Admin console */
export function canAccessAdminConsole(role: AppRole | null | undefined): boolean {
  return !!role && ADMIN_CONSOLE_ROLES.includes(role)
}

/** Owner/Admin, GM, Ops Manager — invite users, manage personnel, change roles */
export function canManageUsers(role: AppRole | null | undefined): boolean {
  return !!role && USER_MANAGER_ROLES.includes(role)
}

const OFFICE_ROLES: AppRole[] = [
  'admin',
  'general_manager',
  'operations_manager',
  'estimator',
  'office_manager',
  'bookkeeper',
  'project_manager',
  'project_coordinator',
  'project_engineer',
  'site_supervisor',
  'safety_officer',
]

export function isOfficeRole(role: AppRole | null | undefined): boolean {
  return !!role && OFFICE_ROLES.includes(role)
}

export function canChangeJobStatus(role: AppRole | null | undefined): boolean {
  return isOfficeRole(role)
}

export function canPostNotices(role: AppRole | null | undefined): boolean {
  return isOfficeRole(role)
}

/** Import / trash / metadata on job documents (Phase 1 Document Library). */
export function canManageJobDocuments(role: AppRole | null | undefined): boolean {
  if (!role) return false
  return (
    canAccessAdminConsole(role) ||
    role === 'project_manager' ||
    role === 'project_coordinator' ||
    role === 'project_engineer' ||
    role === 'site_supervisor' ||
    role === 'crew_lead' ||
    role === 'estimator' ||
    role === 'office_manager'
  )
}

/** Permanent purge — Owner/Admin only (Document Library Phase 2). */
export function canPurgeDocuments(role: AppRole | null | undefined): boolean {
  return role === 'admin'
}

/** Legal hold on/off — Owner/Admin only. */
export function canSetDocumentLegalHold(role: AppRole | null | undefined): boolean {
  return role === 'admin'
}

/** Subcontractor on an assigned job may upload Submittals only (Phase 4). */
export function canUploadJobSubmittals(role: AppRole | null | undefined): boolean {
  return role === 'subcontractor'
}

/** Field users who can pin Current Docs offline. */
export function canPinJobDocuments(role: AppRole | null | undefined): boolean {
  if (!role) return false
  return (
    canManageJobDocuments(role) ||
    role === 'crew' ||
    role === 'tradesperson' ||
    role === 'laborer' ||
    role === 'apprentice' ||
    role === 'equipment_operator' ||
    role === 'crew_lead' ||
    role === 'site_supervisor' ||
    role === 'safety_officer'
  )
}

export function roleLabel(role: AppRole): string {
  return ROLE_LABELS[role] ?? role
}

/** Operations console roles — create/edit customer communications on a job. */
export function canManageCustomerCommunications(role: AppRole | null | undefined): boolean {
  return canAccessAdminConsole(role)
}

/** Operations console roles — estimates, invoices, payments, PDF export. */
export function canManageBilling(role: AppRole | null | undefined): boolean {
  return canAccessAdminConsole(role)
}

const CRM_ROLES: AppRole[] = [
  'admin',
  'general_manager',
  'operations_manager',
  'estimator',
  'office_manager',
  'project_manager',
]

/** Sales / office roles that can run the simplified CRM pipeline. */
export function canAccessCrm(role: AppRole | null | undefined): boolean {
  return !!role && CRM_ROLES.includes(role)
}

const SUPERVISOR_PLUS_ROLES: AppRole[] = [
  'admin',
  'general_manager',
  'operations_manager',
  'estimator',
  'office_manager',
  'bookkeeper',
  'project_manager',
  'project_coordinator',
  'project_engineer',
  'site_supervisor',
  'safety_officer',
  'crew_lead',
]

/** Whether the user’s role may see a communication with the given visibility. */
export function canViewCustomerCommunication(
  role: AppRole | null | undefined,
  visibility: CommunicationVisibility,
): boolean {
  if (!role) return false
  if (visibility === 'all') return true
  if (visibility === 'operations') return canAccessAdminConsole(role)
  if (visibility === 'supervisor') return SUPERVISOR_PLUS_ROLES.includes(role)
  return false
}
