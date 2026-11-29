/**
 * VAZEDGAME — Logout
 *
 * Endpoint: POST /api/auth/logout
 *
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
  const cookie = req.headers.cookie || '';
  const refreshMatch = cookie.match(/supabase_refresh_token=([^;]+)/);

  if (refreshMatch && supabaseUrl && supabaseAnonKey) {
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

  // Clear both cookies
  const expires = new Date(0).toUTCString();
  res.setHeader('Set-Cookie', [
    `supabase_access_token=; Path=/; HttpOnly; Secure; SameSite=Strict; Expires=${expires}`,
    `supabase_refresh_token=; Path=/; HttpOnly; Secure; SameSite=Strict; Expires=${expires}`,
  ]);

  return res.status(200).json({
    success: true,
    message: 'Sistemdən çıxış etdiniz.',
  });
}