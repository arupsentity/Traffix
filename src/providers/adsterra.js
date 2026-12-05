// Adsterra advertiser API connector.
// Credentials stay in server environment variables and are never returned to the browser.
const API = 'https://api3.adsterratools.com/advertiser';

export function adsterraConfigured() {
  return Boolean(process.env.ADSTERRA_API_KEY);
}

async function request(path, options = {}) {
  if (!adsterraConfigured()) throw new Error('ADSTERRA_API_KEY is not configured');
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      'X-API-Key': process.env.ADSTERRA_API_KEY,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Adsterra API returned HTTP ${response.status}`);
  try { return JSON.parse(body); } catch { throw new Error('Adsterra returned an unreadable response'); }
}

// Campaign inventory endpoint is documented by Adsterra and validates advertiser API access.
export async function adsterraAccountCheck() {
  const data = await request('/campaigns.json');
  return { connected: true, campaigns: Array.isArray(data) ? data.length : (Array.isArray(data?.items) ? data.items.length : null) };
}

export async function adsterraCampaigns() {
  return request('/campaigns.json');
}
