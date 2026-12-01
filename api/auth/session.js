/**
 * VAZEDGAME — Session Check and Management
 *
 * Endpoint: GET /api/auth/session (check session)
 *           POST /api/auth/session (handle auth operations: refresh, logout)
 *
 * Standard Vercel serverless function format (@vercel/node).
 */

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({
      success: false,
      error: 'Server xətası: Supabase konfiqurasiyası yoxdur.'
    });
  }

  // GET: check current session
  if (req.method === 'GET') {
    return handleSessionCheck(req, res, supabaseUrl, supabaseAnonKey);
  }

  // POST: authentication operations
  if (req.method === 'POST') {
    return handleAuthOperations(req, res, supabaseUrl, supabaseAnonKey);
  }

  return res.status(405).json({
    success: false,
    error: 'Yalnız GET və POST əməliyyatları icazə verilir.'
  });
}

/**
 * Read request body from Node.js IncomingMessage.
 * @vercel/node does not provide req.json() — use streams instead.
 */
function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
    req.on('error', (err) => reject(err));
  });
}

/**
 * Check current session via Supabase /auth/v1/user
 */
async function handleSessionCheck(req, res, supabaseUrl, supabaseAnonKey) {
  const cookie = req.headers.cookie || '';
  const accessMatch = cookie.match(/supabase_access_token=([^;]+)/);
  const refreshMatch = cookie.match(/supabase_refresh_token=([^;]+)/);

  if (!accessMatch) {
    res.setHeader('Set-Cookie', [
      'supabase_access_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
      'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
    ]);
    return res.status(401).json({
      success: false,
      authenticated: false,
      error: 'Oturum yoxlanmadı.',
    });
  }

  const accessToken = accessMatch[1];

  try {
    const resp = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        'apikey': supabaseAnonKey,
        'Authorization': `Bearer ${accessToken}`,
      },
    });

    const userData = await resp.json().catch(() => ({}));
    console.log('Session user check status:', resp.status);
    console.log('Session user check body:', JSON.stringify(userData));

    if (resp.ok && userData && userData.user) {
      // Session valid - refresh cookies
      const maxAge = 60 * 60 * 24 * 30;
      res.setHeader('Set-Cookie', [
        `supabase_access_token=${accessToken}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
        refreshMatch
          ? `supabase_refresh_token=${refreshMatch[1]}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`
          : 'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
      ]);
      return res.status(200).json({
        success: true,
        authenticated: true,
        user: userData.user,
      });
    }

    // Token invalid or expired - try refresh
    if (refreshMatch) {
      const refreshResp = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
        },
        body: JSON.stringify({ refresh_token: refreshMatch[1] }),
      });

      const refreshData = await refreshResp.json().catch(() => ({}));
      console.log('Session refresh status:', refreshResp.status);
      console.log('Session refresh body:', JSON.stringify(refreshData));

      if (refreshResp.ok) {
        const tokens = refreshData;
        if (tokens.session && tokens.session.access_token && tokens.session.refresh_token) {
          const maxAge = Math.floor(tokens.session.expires_in);
          res.setHeader('Set-Cookie', [
            `supabase_access_token=${tokens.session.access_token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
            `supabase_refresh_token=${tokens.session.refresh_token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
          ]);
          return res.status(200).json({
            success: true,
            authenticated: true,
            user: tokens.session.user,
            refreshed: true,
          });
        }
      }
    }

    // Refresh failed - clear cookies
    res.setHeader('Set-Cookie', [
      'supabase_access_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
      'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
    ]);
    return res.status(401).json({
      success: false,
      authenticated: false,
      error: 'Oturum yenilənə bilmədi.',
    });
  } catch (err) {
    console.error('Session check error:', err.name, err.message);
    res.setHeader('Set-Cookie', [
      'supabase_access_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
      'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
    ]);
    return res.status(500).json({
      success: false,
      authenticated: false,
      error: 'Oturum yoxlanmasında xəta baş verdi.',
    });
  }
}

/**
 * Handle POST auth operations (login, refresh, logout)
 */
async function handleAuthOperations(req, res, supabaseUrl, supabaseAnonKey) {
  // Read request body using Node.js streams (@vercel/node does not have req.json())
  const body = await readRequestBody(req);
  const { action } = JSON.parse(body || '{}');

  if (action === 'login') {
    return res.status(400).json({
      success: false,
      error: 'Login əməliyyatı /api/auth/login endpointundan icra edilməlidir.',
    });
  }

  if (action === 'refresh') {
    const cookie = req.headers.cookie || '';
    const refreshMatch = cookie.match(/supabase_refresh_token=([^;]+)/);

    if (!refreshMatch) {
      return res.status(401).json({
        success: false,
        error: 'Təcildə ediləcək yeniləmə tokeni tapılmadı.',
      });
    }

    try {
      const resp = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
        },
        body: JSON.stringify({ refresh_token: refreshMatch[1] }),
      });

      if (!resp.ok) {
        res.setHeader('Set-Cookie', [
          'supabase_access_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
          'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
        ]);
        return res.status(401).json({
          success: false,
          error: 'Yeniləmə tokeni etibarsızdır.',
        });
      }

      const tokens = await resp.json();
      const maxAge = Math.floor(tokens.session.expires_in);
      res.setHeader('Set-Cookie', [
        `supabase_access_token=${tokens.session.access_token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
        `supabase_refresh_token=${tokens.session.refresh_token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
      ]);
      return res.status(200).json({
        success: true,
        authenticated: true,
        user: tokens.session.user,
        refreshed: true,
      });
    } catch (err) {
      console.error('Refresh error:', err.name, err.message);
      return res.status(500).json({
        success: false,
        error: 'Yeniləmə başa çatmadı.',
      });
    }
  }

  if (action === 'logout') {
    const cookie = req.headers.cookie || '';
    const refreshMatch = cookie.match(/supabase_refresh_token=([^;]+)/);

    if (refreshMatch) {
      try {
        await fetch(`${supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: supabaseAnonKey,
          },
          body: JSON.stringify({ refresh_token: refreshMatch[1] }),
        });
      } catch (err) {
        console.error('Supabase logout error:', err.message);
      }
    }

    res.setHeader('Set-Cookie', [
      'supabase_access_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
      'supabase_refresh_token=; Path=/; HttpOnly; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict',
    ]);
    return res.status(200).json({
      success: true,
      message: 'Sistemdən çıxış etdiniz.',
    });
  }

  return res.status(400).json({
    success: false,
    error: 'Naməlum əməliyyat.',
  });
}