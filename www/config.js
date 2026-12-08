// CoolFix settings. Ligtas itong i-publish: ang anon key ay pampubliko,
// at ang data ay protektado ng Row Level Security sa Supabase.
window.COOLFIX_CONFIG = {
  supabaseUrl: "https://kgjaxvggvowkczhnpgqh.supabase.co",
  supabaseAnonKey: "sb_publishable_XBGGd8qNw3t-40t3CyNxBA_DJ7SBBP-",
  googleLogin: false,     // gawing true kapag naka-on na ang Google provider sa Supabase
  mapsKey: "AIzaSyBpacapMuWKvMXw2Q62VFsHd4UvDr5_-Mg",             // opsyonal: Google Maps JavaScript API key
  captchaKey: "0x4AAAAAAGmF5YlmGAAjdsxM"          // Cloudflare Turnstile SITE key (pampubliko). Walang laman = naka-off ang CAPTCHA.
};
