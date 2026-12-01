/**
 * VAZEDGAME — Login
 *
 * Endpoint: POST /api/auth/login
 *
 * Authentication via Supabase Auth using the password grant type.
 * Standard Vercel serverless function format (@vercel/node).
 */

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Yalnız POST əməliyyatı icazə verilir.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({
      success: false,
      error: 'Server xətası: Supabase konfiqurasiyası yoxdur.'
    });
  }

  try {
    // Read request body using Node.js streams (@vercel/node does not have req.json())
    const body = await readRequestBody(req);
    const { email, password } = JSON.parse(body);

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'İstifadəçi adı və ya şifrə daxil edin.'
      });
    }

    const resp = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({
        email,
        password,
      }),
    });

    const data = await resp.json();

    console.log('Supabase login status:', resp.status);
    console.log('Supabase login body:', JSON.stringify(data));

    if (!resp.ok) {
      return res.status(401).json({
        success: false,
        error: 'Yanlış e-poçt və ya şifrə. Daxil olma imkan yoxdur.',
      });
    }

    if (data && data.session && data.session.access_token) {
      const maxAge = Math.floor(data.session.expires_in / 1000);
      res.setHeader('Set-Cookie', [
        `supabase_access_token=${data.session.access_token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
        `supabase_refresh_token=${data.session.refresh_token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`,
      ]);
      return res.status(200).json({
        success: true,
        user: data.user,
        session: data.session.access_token,
        requireEmailVerification: false,
      });
    } else {
      return res.status(401).json({
        success: false,
        error: 'Yanlış e-poçt və ya şifrə. Daxil olma imkan yoxdur.',
      });
    }

  } catch (err) {
    console.error('Login error:', err.name, err.message);
    return res.status(401).json({
      success: false,
      error: 'Xəta baş verdi. Yanlış credentials.',
    });
  }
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