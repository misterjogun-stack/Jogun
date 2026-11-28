// Daily Vercel cron: read one row from the game's Supabase project so the
// free-plan project is never paused for inactivity (friend matches relay
// through its Realtime service).
const SB_URL = 'https://prcapdswmhnscqkdcyrj.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InByY2FwZHN3bWhuc2Nxa2RjeXJqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NTM1OTcsImV4cCI6MjExMTQyOTU5N30.wodU6r9xC41c-8CRuQi8ZmR0prjiOSAs3SZ7Gkp1yBg';

module.exports = async (req, res) => {
  try {
    const r = await fetch(`${SB_URL}/rest/v1/keepalive?select=id`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status });
  } catch (e) {
    res.status(502).json({ ok: false, error: String((e && e.message) || e) });
  }
};
