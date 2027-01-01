import type { AppRole } from '../../types/auth'
import type {
  CommunicationMessageType,
  CommunicationPriority,
  CommunicationVisibility,
  JobStatus,
  LogStatus,
  PhotoCategory,
} from '../../types'
import type { EstimateStatus, InvoiceStatus } from '../../types/billing'
import type {
  AssignmentStatus,
  CompanyRelationshipStatus,
  CompanyType,
  DocumentCategory,
  PersonnelClassification,
  PersonnelStatus,
  PreferredContactMethod,
  VerificationStatus,
} from '../../types/personnel'

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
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
        Insert: {
          id: string
          full_name: string
          title?: string | null
          phone?: string | null
          email: string
          app_role?: AppRole
          active?: boolean
        }
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
      }
      projects: {
        Row: {
          id: string
          job_number: string
          name: string
          client: string
          description: string
          job_type: string
          status: JobStatus
          scheduled_date: string | null
          schedule_start_date: string | null
          schedule_end_date: string | null
          start_time: string
          address: string
          city: string
          state: string
          zip: string
          parking_instructions: string
          entrance_info: string
          access_instructions: string
          scope_of_work: string
          important_instructions: string
          required_materials: string
          safety_considerations: string
          site_notes: string
          lat: number | null
          lng: number | null
          checklist: Json
          materials: Json
          documents: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          job_number?: string
          name: string
          client?: string
          description?: string
          job_type?: string
          status?: JobStatus
          scheduled_date?: string | null
          schedule_start_date?: string | null
          schedule_end_date?: string | null
          start_time?: string
          address?: string
          city?: string
          state?: string
          zip?: string
          parking_instructions?: string
          entrance_info?: string
          access_instructions?: string
          scope_of_work?: string
          important_instructions?: string
          required_materials?: string
          safety_considerations?: string
          site_notes?: string
          lat?: number | null
          lng?: number | null
          checklist?: Json
          materials?: Json
          documents?: Json
        }
        Update: Partial<Database['public']['Tables']['projects']['Insert']>
      }
      project_assignments: {
        Row: {
          project_id: string
          user_id: string
          assignment_role: string
          created_at: string
        }
        Insert: {
          project_id: string
          user_id: string
          assignment_role?: string
        }
        Update: Partial<Database['public']['Tables']['project_assignments']['Insert']>
      }
      project_notices: {
        Row: {
          id: string
          project_id: string
          body: string
          author_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          body: string
          author_id?: string | null
        }
        Update: Partial<Database['public']['Tables']['project_notices']['Insert']>
      }
      daily_logs: {
        Row: {
          id: string
          project_id: string
          author_id: string
          log_date: string
          work_completed: string
          materials_used: string
          issues: string
          notes_for_next: string
          status: LogStatus
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          author_id: string
          log_date?: string
          work_completed?: string
          materials_used?: string
          issues?: string
          notes_for_next?: string
          status?: LogStatus
        }
        Update: Partial<Database['public']['Tables']['daily_logs']['Insert']>
      }
      customer_communications: {
        Row: {
          id: string
          project_id: string
          recipient_name: string
          sender_name: string
          communicated_on: string
          communicated_at: string | null
          device_type: string
          message_type: CommunicationMessageType
          priority: CommunicationPriority
          visibility: CommunicationVisibility
          body: string
          author_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          recipient_name: string
          sender_name: string
          communicated_on?: string
          communicated_at?: string | null
          device_type?: string
          message_type?: CommunicationMessageType
          priority?: CommunicationPriority
          visibility?: CommunicationVisibility
          body: string
          author_id?: string | null
        }
        Update: Partial<Database['public']['Tables']['customer_communications']['Insert']>
      }
      estimates: {
        Row: {
          id: string
          project_id: string
          estimate_number: string
          title: string
          customer_name: string
          customer_email: string
          customer_phone: string
          status: EstimateStatus
          notes: string
          warranty_clause: string
          payment_schedule: unknown
          tax_rate_pct: number
          valid_until: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          estimate_number: string
          title?: string
          customer_name?: string
          customer_email?: string
          customer_phone?: string
          status?: EstimateStatus
          notes?: string
          warranty_clause?: string
          payment_schedule?: unknown
          tax_rate_pct?: number
          valid_until?: string | null
          created_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['estimates']['Insert']>
      }
      estimate_line_items: {
        Row: {
          id: string
          estimate_id: string
          sort_order: number
          description: string
          quantity: number
          unit: string
          unit_price: number
          created_at: string
        }
        Insert: {
          id?: string
          estimate_id: string
          sort_order?: number
          description?: string
          quantity?: number
          unit?: string
          unit_price?: number
        }
        Update: Partial<Database['public']['Tables']['estimate_line_items']['Insert']>
      }
      invoices: {
        Row: {
          id: string
          project_id: string
          estimate_id: string | null
          invoice_number: string
          title: string
          customer_name: string
          customer_email: string
          customer_phone: string
          status: InvoiceStatus
          notes: string
          warranty_clause: string
          payment_schedule: unknown
          tax_rate_pct: number
          due_date: string | null
          amount_paid: number
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          estimate_id?: string | null
          invoice_number: string
          title?: string
          customer_name?: string
          customer_email?: string
          customer_phone?: string
          status?: InvoiceStatus
          notes?: string
          warranty_clause?: string
          payment_schedule?: unknown
          tax_rate_pct?: number
          due_date?: string | null
          amount_paid?: number
          created_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['invoices']['Insert']>
      }
      invoice_line_items: {
        Row: {
          id: string
          invoice_id: string
          sort_order: number
          description: string
          quantity: number
          unit: string
          unit_price: number
          created_at: string
        }
        Insert: {
          id?: string
          invoice_id: string
          sort_order?: number
          description?: string
          quantity?: number
          unit?: string
          unit_price?: number
        }
        Update: Partial<Database['public']['Tables']['invoice_line_items']['Insert']>
      }
      invoice_payments: {
        Row: {
          id: string
          invoice_id: string
          amount: number
          paid_on: string
          method: string
          note: string
          recorded_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          invoice_id: string
          amount: number
          paid_on?: string
          method?: string
          note?: string
          recorded_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['invoice_payments']['Insert']>
      }
      photos: {
        Row: {
          id: string
          project_id: string
          author_id: string
          category: PhotoCategory
          caption: string
          group_id: string | null
          storage_path: string
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          author_id: string
          category?: PhotoCategory
          caption?: string
          group_id?: string | null
          storage_path: string
        }
        Update: Partial<Database['public']['Tables']['photos']['Insert']>
      }
      photo_groups: {
        Row: {
          id: string
          project_id: string
          name: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          name: string
          created_by?: string | null
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['photo_groups']['Insert']>
      }
      activity: {
        Row: {
          id: string
          project_id: string
          author_id: string | null
          activity_type: string
          title: string
          body: string
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          author_id?: string | null
          activity_type: string
          title: string
          body?: string
        }
        Update: Partial<Database['public']['Tables']['activity']['Insert']>
      }
      site_contacts: {
        Row: {
          id: string
          project_id: string
          full_name: string
          contact_role: string
          phone: string
          email: string | null
          is_primary: boolean
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          full_name: string
          contact_role?: string
          phone?: string
          email?: string | null
          is_primary?: boolean
        }
        Update: Partial<Database['public']['Tables']['site_contacts']['Insert']>
      }
      companies: {
        Row: {
          id: string
          name: string
          company_type: CompanyType
          business_phone: string
          business_email: string
          trade_specialty: string
          relationship_status: CompanyRelationshipStatus
          created_at: string
          updated_at: string
          archived_at: string | null
        }
        Insert: {
          id?: string
          name: string
          company_type?: CompanyType
          business_phone?: string
          business_email?: string
          trade_specialty?: string
          relationship_status?: CompanyRelationshipStatus
          archived_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['companies']['Insert']>
      }
      personnel: {
        Row: {
          id: string
          personnel_code: string
          first_name: string
          middle_name: string
          last_name: string
          preferred_name: string
          avatar_path: string | null
          work_email: string
          mobile_phone: string
          work_phone: string
          preferred_contact_method: PreferredContactMethod | null
          business_address: string
          city: string
          state: string
          zip: string
          classification: PersonnelClassification
          job_title: string
          department: string
          primary_role: string
          additional_roles: string[]
          reports_to: string | null
          status: PersonnelStatus
          start_date: string | null
          end_date: string | null
          work_arrangement: string
          primary_work_location: string
          service_territory: string
          availability: string
          linked_user_id: string | null
          website_category: 'leadership' | 'field' | 'office' | null
          website_published: boolean
          website_published_at: string | null
          website_published_by: string | null
          website_slug: string | null
          website_sort_order: number
          created_at: string
          updated_at: string
          archived_at: string | null
        }
        Insert: {
          id?: string
          personnel_code?: string
          first_name: string
          middle_name?: string
          last_name: string
          preferred_name?: string
          avatar_path?: string | null
          work_email?: string
          mobile_phone?: string
          work_phone?: string
          preferred_contact_method?: PreferredContactMethod | null
          business_address?: string
          city?: string
          state?: string
          zip?: string
          classification?: PersonnelClassification
          job_title?: string
          department?: string
          primary_role?: string
          additional_roles?: string[]
          reports_to?: string | null
          status?: PersonnelStatus
          start_date?: string | null
          end_date?: string | null
          work_arrangement?: string
          primary_work_location?: string
          service_territory?: string
          availability?: string
          linked_user_id?: string | null
          website_category?: 'leadership' | 'field' | 'office' | null
          website_published?: boolean
          website_published_at?: string | null
          website_published_by?: string | null
          website_slug?: string | null
          website_sort_order?: number
          archived_at?: string | null
        }
        Update: Partial<Database['public']['Tables']['personnel']['Insert']>
      }
      personnel_company_affiliations: {
        Row: {
          id: string
          personnel_id: string
          company_id: string
          is_primary: boolean
          notes: string
          created_at: string
        }
        Insert: {
          id?: string
          personnel_id: string
          company_id: string
          is_primary?: boolean
          notes?: string
        }
        Update: Partial<Database['public']['Tables']['personnel_company_affiliations']['Insert']>
      }
      personnel_sensitive: {
        Row: {
          personnel_id: string
          personal_email: string
          emergency_contact_name: string
          emergency_contact_relationship: string
          emergency_contact_phone: string
          internal_notes: string
          updated_at: string
        }
        Insert: {
          personnel_id: string
          personal_email?: string
          emergency_contact_name?: string
          emergency_contact_relationship?: string
          emergency_contact_phone?: string
          internal_notes?: string
        }
        Update: Partial<Database['public']['Tables']['personnel_sensitive']['Insert']>
      }
      personnel_skills: {
        Row: {
          id: string
          personnel_id: string
          primary_trade: string
          secondary_trades: string[]
          specialties: string[]
          notes: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          personnel_id: string
          primary_trade?: string
          secondary_trades?: string[]
          specialties?: string[]
          notes?: string
        }
        Update: Partial<Database['public']['Tables']['personnel_skills']['Insert']>
      }
      personnel_certifications: {
        Row: {
          id: string
          personnel_id: string
          name: string
          issuer: string
          certification_number: string
          issue_date: string | null
          expiration_date: string | null
          verification_status: VerificationStatus
          verification_date: string | null
          notes: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          personnel_id: string
          name: string
          issuer?: string
          certification_number?: string
          issue_date?: string | null
          expiration_date?: string | null
          verification_status?: VerificationStatus
          verification_date?: string | null
          notes?: string
        }
        Update: Partial<Database['public']['Tables']['personnel_certifications']['Insert']>
      }
      personnel_project_assignments: {
        Row: {
          id: string
          personnel_id: string
          project_id: string
          assigned_role: string
          start_date: string | null
          end_date: string | null
          status: AssignmentStatus
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          personnel_id: string
          project_id: string
          assigned_role?: string
          start_date?: string | null
          end_date?: string | null
          status?: AssignmentStatus
        }
        Update: Partial<Database['public']['Tables']['personnel_project_assignments']['Insert']>
      }
      licenses: {
        Row: {
          id: string
          personnel_id: string | null
          company_id: string | null
          license_type: string
          license_number: string
          issuing_authority: string
          license_classification: string
          issue_date: string | null
          expiration_date: string | null
          verification_date: string | null
          verification_status: VerificationStatus
          notes: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          personnel_id?: string | null
          company_id?: string | null
          license_type: string
          license_number?: string
          issuing_authority?: string
          license_classification?: string
          issue_date?: string | null
          expiration_date?: string | null
          verification_date?: string | null
          verification_status?: VerificationStatus
          notes?: string
        }
        Update: Partial<Database['public']['Tables']['licenses']['Insert']>
      }
      insurance_policies: {
        Row: {
          id: string
          personnel_id: string | null
          company_id: string | null
          insurance_type: string
          provider: string
          policy_reference: string
          coverage_expiration: string | null
          workers_comp_status: string
          verification_status: VerificationStatus
          verification_date: string | null
          notes: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          personnel_id?: string | null
          company_id?: string | null
          insurance_type: string
          provider?: string
          policy_reference?: string
          coverage_expiration?: string | null
          workers_comp_status?: string
          verification_status?: VerificationStatus
          verification_date?: string | null
          notes?: string
        }
        Update: Partial<Database['public']['Tables']['insurance_policies']['Insert']>
      }
      personnel_documents: {
        Row: {
          id: string
          personnel_id: string | null
          company_id: string | null
          document_name: string
          category: DocumentCategory
          storage_path: string
          uploaded_by: string | null
          upload_date: string
          issue_date: string | null
          expiration_date: string | null
          verification_status: VerificationStatus
          notes: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          personnel_id?: string | null
          company_id?: string | null
          document_name: string
          category?: DocumentCategory
          storage_path: string
          uploaded_by?: string | null
          upload_date?: string
          issue_date?: string | null
          expiration_date?: string | null
          verification_status?: VerificationStatus
          notes?: string
        }
        Update: Partial<Database['public']['Tables']['personnel_documents']['Insert']>
      }
      conversations: {
        Row: {
          id: string
          kind: 'direct' | 'job' | 'group'
          project_id: string | null
          title: string | null
          created_by: string | null
          archived_at: string | null
          archived_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          kind: 'direct' | 'job' | 'group'
          project_id?: string | null
          title?: string | null
          created_by?: string | null
          archived_at?: string | null
          archived_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['conversations']['Insert']>
      }
      conversation_members: {
        Row: {
          conversation_id: string
          user_id: string
          created_at: string
        }
        Insert: {
          conversation_id: string
          user_id: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['conversation_members']['Insert']>
      }
      messages: {
        Row: {
          id: string
          conversation_id: string
          author_id: string
          body: string
          created_at: string
        }
        Insert: {
          id?: string
          conversation_id: string
          author_id: string
          body: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['messages']['Insert']>
      }
      conversation_reads: {
        Row: {
          conversation_id: string
          user_id: string
          last_read_at: string
        }
        Insert: {
          conversation_id: string
          user_id: string
          last_read_at?: string
        }
        Update: Partial<Database['public']['Tables']['conversation_reads']['Insert']>
      }
      conversation_archives: {
        Row: {
          conversation_id: string
          user_id: string
          archived_at: string
        }
        Insert: {
          conversation_id: string
          user_id: string
          archived_at?: string
        }
        Update: Partial<Database['public']['Tables']['conversation_archives']['Insert']>
      }
      message_attachments: {
        Row: {
          id: string
          message_id: string
          conversation_id: string
          file_name: string
          mime_type: string
          size_bytes: number
          storage_path: string
          created_at: string
        }
        Insert: {
          id?: string
          message_id: string
          conversation_id: string
          file_name: string
          mime_type?: string
          size_bytes?: number
          storage_path: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['message_attachments']['Insert']>
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          user_agent?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['push_subscriptions']['Insert']>
      }
      message_push_deliveries: {
        Row: {
          message_id: string
          created_at: string
        }
        Insert: {
          message_id: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['message_push_deliveries']['Insert']>
      }
      message_notification_preferences: {
        Row: {
          user_id: string
          timezone: string
          schedule_enabled: boolean
          days: Json
          updated_at: string
        }
        Insert: {
          user_id: string
          timezone?: string
          schedule_enabled?: boolean
          days?: Json
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['message_notification_preferences']['Insert']>
      }
      crm_leads: {
        Row: {
          id: string
          project_id: string
          stage: string
          assigned_to: string | null
          source: string
          next_follow_up_at: string | null
          follow_up_note: string
          microsite_url: string
          microsite_slug: string
          microsite_headline: string
          microsite_summary: string
          microsite_notes: string
          microsite_published: boolean
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          stage?: string
          assigned_to?: string | null
          source?: string
          next_follow_up_at?: string | null
          follow_up_note?: string
          microsite_url?: string
          microsite_slug?: string
          microsite_headline?: string
          microsite_summary?: string
          microsite_notes?: string
          microsite_published?: boolean
          created_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['crm_leads']['Insert']>
      }
      job_schedule_milestones: {
        Row: {
          id: string
          project_id: string
          title: string
          category: string
          notes: string
          start_date: string
          end_date: string
          status: string
          sort_order: number
          source: string
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          title: string
          category?: string
          notes?: string
          start_date: string
          end_date: string
          status?: string
          sort_order?: number
          source?: string
          created_by?: string | null
        }
        Update: Partial<Database['public']['Tables']['job_schedule_milestones']['Insert']>
      }
      crm_activities: {
        Row: {
          id: string
          lead_id: string
          author_id: string | null
          kind: string
          body: string
          created_at: string
        }
        Insert: {
          id?: string
          lead_id: string
          author_id?: string | null
          kind?: string
          body: string
        }
        Update: Partial<Database['public']['Tables']['crm_activities']['Insert']>
      }
      personnel_activity_log: {
        Row: {
          id: string
          personnel_id: string | null
          actor_id: string | null
          action: string
          entity_type: string
          entity_id: string | null
          metadata: Record<string, unknown>
          created_at: string
        }
        Insert: {
          id?: string
          personnel_id?: string | null
          actor_id?: string | null
          action: string
          entity_type?: string
          entity_id?: string | null
          metadata?: Record<string, unknown>
        }
        Update: Partial<Database['public']['Tables']['personnel_activity_log']['Insert']>
      }
    }
    Views: Record<string, never>
    Functions: {
      get_or_create_direct_conversation: {
        Args: { p_other: string }
        Returns: string
      }
      get_or_create_job_conversation: {
        Args: { p_project_id: string }
        Returns: string
      }
      get_or_create_group_conversation: {
        Args: Record<string, never>
        Returns: string
      }
      create_group_conversation: {
        Args: { p_title: string; p_member_ids: string[] }
        Returns: string
      }
      set_conversation_archived: {
        Args: { p_conversation_id: string; p_archived: boolean }
        Returns: undefined
      }
      rename_group_conversation: {
        Args: { p_conversation_id: string; p_title: string }
        Returns: string
      }
      message_push_recipient_ids: {
        Args: { p_conversation_id: string; p_author_id: string }
        Returns: { user_id: string }[]
      }
      peek_next_job_number: {
        Args: Record<string, never>
        Returns: string
      }
      can_access_crm: {
        Args: Record<string, never>
        Returns: boolean
      }
      ensure_crm_leads_for_prospects: {
        Args: Record<string, never>
        Returns: number
      }
      create_crm_prospect: {
        Args: {
          p_name: string
          p_client: string
          p_job_type: string
          p_address: string
          p_city: string
          p_state: string
          p_zip: string
          p_contact_name: string
          p_contact_phone: string
          p_contact_email: string
          p_source: string
          p_assigned_to: string | null
        }
        Returns: string
      }
      add_existing_job_to_crm: {
        Args: {
          p_project_id: string
          p_source: string
          p_assigned_to: string | null
        }
        Returns: string
      }
    }
    Enums: {
      app_role: AppRole
      job_status: JobStatus
      log_status: LogStatus
      photo_category: PhotoCategory
      conversation_kind: 'direct' | 'job' | 'group'
      personnel_classification: PersonnelClassification
      personnel_status: PersonnelStatus
      verification_status: VerificationStatus
      document_category: DocumentCategory
    }
  }
}

export type ProjectRow = Database['public']['Tables']['projects']['Row']
export type ProfileRow = Database['public']['Tables']['profiles']['Row']
