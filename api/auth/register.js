/**
 * VAZEDGAME — Register
 *
 * Endpoint: POST /api/auth/register
 * Standard Vercel serverless function format (@vercel/node).
 */

export default async function handler(req, res) {
  // CORS headers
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
    const { email, password, username } = JSON.parse(body);

    if (!email || !password || !username) {
      return res.status(400).json({
        success: false,
        error: 'Bütün sahəlarni doldurun.'
      });
    }

    // Validate username: 3-30 chars, letters/numbers/underscores only
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      return res.status(400).json({
        success: false,
        error: 'İstifadəçi adı 3-30 simvol, hərf/rəqəm/_ olmalıdır.'
      });
    }

    // Validate password: 6-16 chars, letter+number+special char
    const passRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,16}$/;
    if (!passRegex.test(password)) {
      return res.status(400).json({
        success: false,
        error: 'Şifrə 6-16 simvol, hərf+rəqəm+xüsusi simvol ehtiva etməlidir.'
      });
    }

    // Validate email format
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        error: 'Düzgün e-poçt ünvanı daxil edin.'
      });
    }

    // Register user via Supabase Auth
    const signupResp = await fetch(`${supabaseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({
        email,
        password,
        options: {
          data: {
            username: username,
          },
          emailRedirectTo: `${supabaseUrl}/auth/callback`,
        },
      }),
    });

    let signupData;
    try {
      signupData = await signupResp.json();
    } catch (parseErr) {
      console.error('Registration parse error:', parseErr.name, parseErr.message);
      return res.status(500).json({
        success: false,
        error: 'Server xətası: Cavab işlənmədi.'
      });
    }

    console.log('Supabase signup status:', signupResp.status);
    console.log('Supabase signup body:', JSON.stringify(signupData));

    if (!signupResp.ok) {
      let errorMessage = 'Qeydiyyat xətası.';
      const serverMsg = signupData?.message || signupData?.msg || '';
      if (serverMsg) {
        if (serverMsg.includes('already registered') || serverMsg.includes('duplicate')) {
          errorMessage = 'Bu e-poçt ünvanı allaqen istifadə ediliyor.';
        } else if (serverMsg.includes('confirmation email') || serverMsg.includes('email confirm')) {
          errorMessage = 'E-poçt təsdiqləməsi xətası. Zəhmət olmasa, Supabase Dashboard-da email təsdiqləməsini söndürün.';
        } else {
          errorMessage = serverMsg;
        }
      }
      return res.status(400).json({
        success: false,
        error: errorMessage,
      });
    }

    // Registration successful - no email confirmation required per product decision
    return res.status(201).json({
      success: true,
      user: signupData.user,
      requireEmailVerification: false,
      message: 'Qeydiyyat uğurla tamamlandı. E-poçt doğrulaması tələb edilmir.',
    });

  } catch (err) {
    console.error('Registration error:', err.name, err.message);
    return res.status(500).json({
      success: false,
      error: 'Server xətası baş verdi.',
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