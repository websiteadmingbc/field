import type { PhotoCategory, PhotoGroup } from '../../types'
import { getSupabase } from './client'

function requireSupabase() {
  const supabase = getSupabase()
  if (!supabase) throw new Error('Supabase not configured')
  return supabase
}

export function rowToPhotoGroup(row: {
  id: string
  project_id: string
  name: string
  created_by: string | null
  created_at: string
}): PhotoGroup {
  return {
    id: row.id,
    jobId: row.project_id,
    name: row.name,
    createdBy: row.created_by,
    createdAt: row.created_at,
  }
}

export async function createRemotePhotoGroup(input: {
  jobId: string
  name: string
  createdBy: string
}): Promise<PhotoGroup> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('photo_groups')
    .insert({
      project_id: input.jobId,
      name: input.name,
      created_by: input.createdBy,
    })
    .select('*')
    .single()

  if (error || !data) {
    throw new Error(error?.message || 'Could not create photo group')
  }
  return rowToPhotoGroup(data)
}

export async function updateRemotePhoto(
  photoId: string,
  patch: {
    caption?: string
    group_id?: string | null
    category?: PhotoCategory
  },
): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('photos').update(patch).eq('id', photoId)
  if (error) throw new Error(error.message || 'Could not update photo')
}
