// Optional "Pro" translation backend: a Cloudflare Worker that translates with Claude.
// Deploy: npx wrangler deploy (see worker/wrangler.toml), then: npx wrangler secret put ANTHROPIC_API_KEY
// Then in /admin/ -> Languages set "Translation engine" = worker and paste the Worker URL.
const MODEL = 'claude-haiku-5-5';
const cors = origin => ({
  'access-control-allow-origin': origin || '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
});
export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin');
    const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim());
    const ok = allowed.includes('*') || allowed.includes(origin);
    const h = cors(ok ? origin : 'null');
    if (req.method === 'OPTIONS') return new Response(null, {headers: h});
    if (req.method !== 'POST' || !ok) return new Response('Not allowed', {status: 405, headers: h});
    const {text, from, to} = await req.json().catch(() => ({}));
    if (!text || !to || text.length > 2000) return Response.json({error: 'bad request'}, {status: 400, headers: h});
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json'},
      body: JSON.stringify({
        model: env.MODEL || MODEL,
        max_tokens: 1024,
        temperature: 0,
        system: 'You are a live interpreter between a small business owner and their customer. Translate the user text faithfully and politely, keeping the exact meaning, numbers, prices, units and product names. Always use the same standard business wording for the same meaning, whatever the source language. Do not add or drop information. Reply with only the translation, nothing else.',
        messages: [{role: 'user', content: `Translate from ${from || 'auto-detect'} to ${to}:\n\n${text}`}],
      }),
    });
    const d = await r.json();
    const translation = d?.content?.find(c => c.type === 'text')?.text?.trim();
    if (!translation) return Response.json({error: 'translate failed'}, {status: 502, headers: h});
    return Response.json({translation}, {headers: h});
  },
};
