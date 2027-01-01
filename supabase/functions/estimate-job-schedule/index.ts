// Estimate a job schedule baseline from scope of work and a finish date.
// Deploy: npx supabase functions deploy estimate-job-schedule --remote=znkucrtehtyoatxfnozw --yes
// Secrets: OPENAI_API_KEY (required), OPENAI_MODEL (optional, default gpt-4o-mini)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const EDIT_ROLES = new Set([
  'admin',
  'general_manager',
  'operations_manager',
  'project_manager',
  'estimator',
  'office_manager',
])

type Phase = {
  category: string
  title: string
  notes: string
  startDate: string
  endDate: string
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const openaiKey = (Deno.env.get('OPENAI_API_KEY') || '').trim()
    const model = (Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini').trim()

    if (!openaiKey) {
      return json({ error: 'Schedule estimate is not configured. Set OPENAI_API_KEY.' }, 503)
    }
    if (!anonKey) return json({ error: 'Edge Function missing SUPABASE_ANON_KEY' }, 500)

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return json({ error: 'Missing authorization' }, 401)

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser()
    if (callerError || !caller) {
      return json({ error: callerError?.message ? `Unauthorized: ${callerError.message}` : 'Unauthorized' }, 401)
    }

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: callerProfile, error: profileError } = await admin
      .from('profiles')
      .select('app_role, active')
      .eq('id', caller.id)
      .maybeSingle()

    if (profileError || !callerProfile?.active || !EDIT_ROLES.has(String(callerProfile.app_role))) {
      return json({ error: 'You do not have permission to estimate a job schedule.' }, 403)
    }

    const body = await req.json().catch(() => ({}))
    const scope = String(body.scope || '').trim()
    const startDate = String(body.startDate || '').trim()
    const endDate = String(body.endDate || '').trim()
    const jobName = String(body.jobName || '').trim()
    const jobType = String(body.jobType || '').trim()

    if (!scope) return json({ error: 'Scope of work is required.' }, 400)
    if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
      return json({ error: 'Start and finish dates must be YYYY-MM-DD.' }, 400)
    }
    if (endDate < startDate) return json({ error: 'Finish date must be on or after the start date.' }, 400)
    if (scope.length > 8000) return json({ error: 'Scope of work is too long to estimate.' }, 400)

    const prompt = `You schedule construction jobs for a California general contractor.
Job: ${jobName || 'Untitled'}
Type: ${jobType || 'General Construction'}
Start: ${startDate}
Must finish by: ${endDate}

Scope of work:
${scope}

Return JSON only:
{"phases":[{"category":"Permits","title":"Permits and mobilization","notes":"Why this duration","startDate":"${startDate}","endDate":"${startDate}"}]}

Rules:
- 4 to 12 phases grouped by category when the scope has sections.
- Dates are inclusive YYYY-MM-DD.
- First phase starts on or after ${startDate}. Last phase ends on ${endDate}.
- Durations must reflect real construction time, never one day per line unless the window is that short.
- Phases may overlap when trades can run at the same time.
- notes is one short sentence.`

    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'Return only valid JSON for a construction schedule baseline.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    })

    if (!openaiRes.ok) {
      const detail = await openaiRes.text()
      return json({ error: `Schedule estimate failed (${openaiRes.status}). ${detail.slice(0, 180)}` }, 502)
    }

    const payload = await openaiRes.json()
    const content = String(payload?.choices?.[0]?.message?.content || '')
    let parsed: { phases?: Phase[] }
    try {
      parsed = JSON.parse(content) as { phases?: Phase[] }
    } catch {
      return json({ error: 'Schedule estimate returned unreadable data.' }, 502)
    }

    const phases = Array.isArray(parsed.phases) ? parsed.phases : []
    const cleaned = phases
      .map((phase) => ({
        category: String(phase.category || phase.title || '').trim().slice(0, 80),
        title: String(phase.title || phase.category || '').trim().slice(0, 160),
        notes: String(phase.notes || '').trim().slice(0, 400),
        startDate: String(phase.startDate || ''),
        endDate: String(phase.endDate || ''),
      }))
      .filter(
        (phase) =>
          phase.title &&
          isIsoDate(phase.startDate) &&
          isIsoDate(phase.endDate) &&
          phase.endDate >= phase.startDate,
      )

    if (cleaned.length === 0) return json({ error: 'Schedule estimate returned no phases.' }, 502)
    return json({ ok: true, phases: cleaned, model })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Schedule estimate failed.' }, 500)
  }
})
