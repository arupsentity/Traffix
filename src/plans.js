// Four tiers. Credits never expire and roll over month to month.
export const PLANS = {
  free: {
    id: 'free', name: 'Launch', price: 0, credits: 2500, oneTime: true,
    tagline: 'Explore the publisher exchange',
    maxCampaigns: 1, maxDaily: 500, geos: ['worldwide', 'tier3'], api: false, export: false,
    features: ['2,500 credits, once', '1 campaign', 'Up to 500 visits/day', 'Worldwide & emerging markets', 'Live delivery report'],
  },
  starter: {
    id: 'starter', name: 'Starter', price: 499, credits: 120000,
    tagline: 'For growing websites',
    maxCampaigns: 5, maxDaily: 5000, geos: ['worldwide', 'tier3', 'tier2'], api: false, export: true,
    features: ['120,000 credits / month', '5 campaigns', 'Up to 5,000 visits/day', 'Country & device targeting', 'CSV export'],
  },
  growth: {
    id: 'growth', name: 'Growth', price: 1499, credits: 650000, popular: true,
    tagline: 'For teams scaling acquisition',
    maxCampaigns: 25, maxDaily: 25000, geos: ['worldwide', 'tier3', 'tier2', 'tier1'], api: true, export: true,
    features: ['650,000 credits / month', '25 campaigns', 'Up to 25,000 visits/day', 'All geos incl. US, UK, EU', 'REST API access', 'Priority landing page review'],
  },
  agency: {
    id: 'agency', name: 'Agency', price: 4999, credits: 6000000,
    tagline: 'For agencies and multi-site teams',
    maxCampaigns: Infinity, maxDaily: 100000, geos: ['worldwide', 'tier3', 'tier2', 'tier1'], api: true, export: true,
    features: ['6,000,000 credits / month', 'Unlimited campaigns', 'Up to 100,000 visits/day', 'All geos', 'REST API access', 'Dedicated account manager'],
  },
};

export const PLAN_ORDER = ['free', 'starter', 'growth', 'agency'];

// Credits charged per valid visit, by geo group.
export const GEOS = {
  worldwide: { label: 'Worldwide (mixed)', cost: 2, countries: [] },
  tier3: { label: 'Emerging markets', cost: 3, countries: ['IN', 'ID', 'PH', 'VN', 'PK', 'BD', 'NG', 'EG', 'KE', 'MA'] },
  tier2: { label: 'Growth markets', cost: 6, countries: ['BR', 'MX', 'AR', 'TR', 'PL', 'ZA', 'MY', 'TH', 'CO', 'RO'] },
  tier1: { label: 'Premium (US, UK, CA, AU, EU)', cost: 10, countries: ['US', 'GB', 'CA', 'AU', 'DE', 'FR', 'NL', 'SE', 'IE', 'NZ'] },
};

export const plan = (id) => PLANS[id] || PLANS.free;
export const fmt = (n) => (n === Infinity ? 'Unlimited' : Number(n).toLocaleString('en-US'));
