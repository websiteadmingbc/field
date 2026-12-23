// Supabase Edge Function: invite a user and set their profile.
// Deploy: npx supabase functions deploy invite-user --remote=znkucrtehtyoatxfnozw
import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return json({ error: 'Missing authorization' }, 401)
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const {
      data: { user: caller },
      error: callerError,
    } = await callerClient.auth.getUser()
    if (callerError || !caller) {
      return json({ error: 'Unauthorized' }, 401)
    }

    const admin = createClient(supabaseUrl, serviceKey)
    const { data: callerProfile, error: profileError } = await admin
      .from('profiles')
      .select('app_role, active')
      .eq('id', caller.id)
      .maybeSingle()

    const canInvite =
      callerProfile?.active &&
      (callerProfile.app_role === 'admin' ||
        callerProfile.app_role === 'general_manager' ||
        callerProfile.app_role === 'operations_manager')
    if (profileError || !canInvite) {
      return json({ error: 'Only Owner/Admin, General Manager, or Operations Manager can invite users' }, 403)
    }

    const body = await req.json()
    const email = String(body.email || '')
      .trim()
      .toLowerCase()
    const linkOnly = Boolean(body.linkOnly)
    const full_name = String(body.full_name || '').trim()
    const title = String(body.title || '').trim()
    const phone = String(body.phone || '').trim()
    const app_role = String(body.app_role || 'tradesperson')

    if (!email || !full_name) {
      return json({ error: 'Email and full name are required' }, 400)
    }

    const allowed = [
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
      'crew',
      'tradesperson',
      'equipment_operator',
      'laborer',
      'apprentice',
      'subcontractor',
      'client',
    ]
    if (!allowed.includes(app_role)) {
      return json({ error: 'Invalid app role' }, 400)
    }

    const siteUrl = (Deno.env.get('SITE_URL') || '').trim().replace(/\/$/, '')
    if (!siteUrl) {
      return json({ error: 'SITE_URL is not configured for invite redirects' }, 500)
    }

    const redirectTo = `${siteUrl}/auth/callback`
    const existing = await findAuthUserByEmail(admin, email)

    if (!existing) {
      const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name, app_role },
        redirectTo,
      })

      if (inviteError) {
        if (isRateLimit(inviteError.message)) {
          const fallback = await createFallbackSignIn(admin, email, redirectTo, siteUrl, 'invite')
          if (!fallback.userId) return json({ error: inviteError.message }, 400)
          await upsertProfile(admin, {
            id: fallback.userId,
            email,
            full_name,
            title,
            phone,
            app_role,
          })
          return json({
            ok: true,
            id: fallback.userId,
            emailSent: false,
            signInUrl: fallback.signInUrl,
            existed: false,
          })
        }
        return json({ error: inviteError.message }, 400)
      }

      const userId = invited.user?.id
      if (!userId) return json({ error: 'Invite created but no user id returned' }, 500)

      await upsertProfile(admin, { id: userId, email, full_name, title, phone, app_role })
      return json({ ok: true, id: userId, emailSent: true, existed: false })
    }

    await upsertProfile(admin, {
      id: existing.id,
      email,
      full_name,
      title,
      phone,
      app_role,
    })

    // Invited users stay unconfirmed until first sign-in. With public signup off,
    // OTP then fails as if the email was never invited. Confirm on reset/resend.
    if (!existing.email_confirmed_at) {
      const { error: confirmError } = await admin.auth.admin.updateUserById(existing.id, {
        email_confirm: true,
      })
      if (confirmError) {
        return json({ error: confirmError.message }, 400)
      }
    }

    const fallback = await createFallbackSignIn(admin, email, redirectTo, siteUrl, 'magiclink')

    if (linkOnly) {
      if (!fallback.signInUrl) {
        return json({ error: 'Could not create a sign-in link' }, 400)
      }
      return json({
        ok: true,
        id: existing.id,
        emailSent: false,
        signInUrl: fallback.signInUrl,
        existed: true,
        confirmed: true,
      })
    }

    const mailer = createClient(supabaseUrl, anonKey)
    const { error: otpError } = await mailer.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: redirectTo,
        shouldCreateUser: false,
      },
    })

    if (!otpError) {
      return json({
        ok: true,
        id: existing.id,
        emailSent: true,
        signInUrl: fallback.signInUrl,
        existed: true,
      })
    }

    if (!fallback.signInUrl) {
      return json({ error: otpError.message }, 400)
    }

    return json({
      ok: true,
      id: existing.id,
      emailSent: false,
      signInUrl: fallback.signInUrl,
      existed: true,
      warning: isRateLimit(otpError.message)
        ? 'Sign-in email could not be sent because the email limit was reached. Copy the sign-in link below and share it instead.'
        : otpError.message,
    })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500)
  }
})

async function findAuthUserByEmail(admin: SupabaseClient, email: string): Promise<User | null> {
  const { data: profile } = await admin.from('profiles').select('id').eq('email', email).maybeSingle()
  if (profile?.id) {
    const { data } = await admin.auth.admin.getUserById(profile.id)
    if (data.user) return data.user
  }

  for (let page = 1; page <= 10; page += 1) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    const match = data.users.find((user) => user.email?.toLowerCase() === email)
    if (match) return match
    if (data.users.length < 200) break
  }
  return null
}

async function upsertProfile(
  admin: SupabaseClient,
  input: {
    id: string
    email: string
    full_name: string
    title: string
    phone: string
    app_role: string
  },
) {
  const { error } = await admin.from('profiles').upsert({
    id: input.id,
    email: input.email,
    full_name: input.full_name,
    title: input.title || null,
    phone: input.phone || null,
    app_role: input.app_role,
    active: true,
  })
  if (error) throw new Error(error.message)
}

async function createFallbackSignIn(
  admin: SupabaseClient,
  email: string,
  redirectTo: string,
  siteUrl: string,
  type: 'invite' | 'magiclink',
): Promise<{ userId: string | null; signInUrl: string | null }> {
  const { data, error } = await admin.auth.admin.generateLink({
    type,
    email,
    options: { redirectTo },
  })
  if (error || !data.properties?.hashed_token) {
    return { userId: data.user?.id ?? null, signInUrl: null }
  }

  const verifyType = data.properties.verification_type || type
  return {
    userId: data.user?.id ?? null,
    signInUrl: `${siteUrl}/auth/callback?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=${encodeURIComponent(verifyType)}`,
  }
}

function isRateLimit(message: string): boolean {
  return /rate limit|over_email_send_rate_limit|429/i.test(message)
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
