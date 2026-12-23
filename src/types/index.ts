export type JobStatus = 'prospect' | 'scheduled' | 'in_progress' | 'completed' | 'on_hold' | 'archived'
export type JobType =
  | 'Residential Remodeling'
  | 'Kitchen Renovation'
  | 'Commercial Tenant Improvement'
  | 'Exterior Renovation'
  | 'General Construction'
  | 'Property Maintenance'
export type PhotoCategory = 'before' | 'estimation' | 'progress' | 'after' | 'issue'
export type LogStatus = 'draft' | 'submitted'
export type CommunicationMessageType = 'text' | 'email' | 'phone' | 'other'
export type CommunicationPriority = 'low' | 'normal' | 'high' | 'urgent'
/** Who can see the record after save */
export type CommunicationVisibility = 'all' | 'supervisor' | 'operations'
export type MaterialStatus = 'needed' | 'ordered' | 'delivered' | 'missing'
export type NotificationType =
  | 'assignment'
  | 'contact'
  | 'instruction'
  | 'schedule'
  | 'materials'
  | 'note'
  | 'export'

export interface Contact {
  id: string
  name: string
  role: string
  phone: string
  email?: string
  isCrew?: boolean
  associatedJobIds?: string[]
}

export interface ChecklistItem {
  id: string
  label: string
  completed: boolean
}

export interface MaterialItem {
  id: string
  name: string
  quantity: string
  status: MaterialStatus
  notes?: string
}

export interface DocumentItem {
  id: string
  title: string
  type: string
  description: string
}

export interface Job {
  id: string
  jobNumber: string
  name: string
  customer: string
  description: string
  type: JobType
  status: JobStatus
  scheduledDate: string
  startTime: string
  address: string
  city: string
  state: string
  zip: string
  parkingInstructions: string
  entranceInfo: string
  accessInstructions: string
  scopeOfWork: string
  importantInstructions: string
  requiredMaterials: string
  safetyConsiderations: string
  siteNotes: string
  primaryContactId: string
  projectManagerId: string
  siteSupervisorId: string
  otherContactIds: string[]
  assignedCrewIds: string[]
  checklist: ChecklistItem[]
  materials: MaterialItem[]
  documents: DocumentItem[]
  notices: string[]
  lat: number
  lng: number
}

export interface DailyLog {
  id: string
  jobId: string
  date: string
  workCompleted: string
  materialsUsed: string
  issues: string
  notesForNext: string
  photoIds: string[]
  status: LogStatus
  createdAt: string
  updatedAt: string
  authorId: string
}

export interface JobNote {
  id: string
  jobId: string
  content: string
  authorId: string
  createdAt: string
}

export interface CustomerCommunication {
  id: string
  jobId: string
  recipientName: string
  senderName: string
  communicatedOn: string
  communicatedAt: string | null
  deviceType: string
  messageType: CommunicationMessageType
  priority: CommunicationPriority
  visibility: CommunicationVisibility
  body: string
  authorId: string | null
  createdAt: string
  updatedAt: string
}

export interface PhotoGroup {
  id: string
  jobId: string
  name: string
  createdBy: string | null
  createdAt: string
}

export interface JobPhoto {
  id: string
  jobId: string
  category: PhotoCategory
  /** Display name for the photo */
  caption: string
  groupId: string | null
  createdAt: string
  authorId: string
  /** IndexedDB blob key — same as id for uploaded photos */
  blobKey: string
  /** For demo seed photos without blobs */
  placeholderColor?: string
  placeholderLabel?: string
}

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  body: string
  jobId?: string
  createdAt: string
  read: boolean
}

export interface ActivityItem {
  id: string
  jobId: string
  type: 'note' | 'photo' | 'log' | 'status' | 'checklist' | 'material'
  title: string
  body: string
  createdAt: string
  authorId?: string
}

export type ConversationKind = 'direct' | 'job' | 'group'

export interface Conversation {
  id: string
  kind: ConversationKind
  projectId: string | null
  title: string | null
  createdBy: string | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface ConversationMember {
  conversationId: string
  userId: string
}

export interface MessageAttachment {
  id: string
  messageId: string
  conversationId: string
  fileName: string
  mimeType: string
  sizeBytes: number
  storagePath: string
  createdAt: string
  localUrl?: string
}

export interface ChatMessage {
  id: string
  conversationId: string
  authorId: string
  body: string
  createdAt: string
  attachments: MessageAttachment[]
}

export interface ConversationRead {
  conversationId: string
  userId: string
  lastReadAt: string
}

export interface ConversationArchive {
  conversationId: string
  userId: string
  archivedAt: string
}

export interface MessagingSnapshot {
  conversations: Conversation[]
  members: ConversationMember[]
  messages: ChatMessage[]
  reads: ConversationRead[]
  archives: ConversationArchive[]
}

export interface AppData {
  version: number
  currentUserId: string
  jobs: Job[]
  contacts: Contact[]
  dailyLogs: DailyLog[]
  customerCommunications: CustomerCommunication[]
  notes: JobNote[]
  photos: JobPhoto[]
  photoGroups: PhotoGroup[]
  notifications: AppNotification[]
  activity: ActivityItem[]
}

export const DATA_VERSION = 1
export const STORAGE_KEY = 'britton-field-data'
