/**
 * VAZEDGAME — Register
 *
 * Endpoint: POST /api/auth/register
 * Standard Vercel serverless function format.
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
    const { email, password, username } = await req.json();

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
    let signupResp;
    let signupData;
    try {
      signupResp = await fetch(`${supabaseUrl}/auth/v1/signup`, {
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
    } catch (fetchErr) {
      console.error('Registration fetch error:', fetchErr.message);
      return res.status(500).json({
        success: false,
        error: 'Server xətası: Supabase qoşulma xətası.'
      });
    }

    try {
      signupData = await signupResp.json();
    } catch (parseErr) {
      console.error('Registration parse error:', parseErr.message);
      return res.status(500).json({
        success: false,
        error: 'Server xətası: Cavab işlənmədi.'
      });
    }

    if (!signupResp.ok) {
      let errorMessage = 'Qeydiyyat xətası.';
      if (signupData?.message) {
        if (signupData.message.includes('already registered') || signupData.message.includes('duplicate')) {
          errorMessage = 'Bu e-poçt ünvanı allaqen istifadə ediliyor.';
        } else {
          errorMessage = signupData.message;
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