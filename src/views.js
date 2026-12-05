import { PLANS, PLAN_ORDER, GEOS, plan, fmt } from './plans.js';

export const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = (t) => new Date(t).toISOString().slice(0, 10);

const logo = `<a class="logo" href="/" aria-label="Who Send You home"><svg viewBox="0 0 44 44" width="40" height="40"><defs><linearGradient id="brand" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FF765E"/><stop offset="1" stop-color="#E94F35"/></linearGradient></defs><rect width="44" height="44" rx="15" fill="url(#brand)"/><path d="M10 23h19m-8-8 8 8-8 8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Who Send You<span class="logo-dot">.</span></span></a>`;

export function layout({ title, user, body, app = false, flash = '' }) {
  const nav = app
    ? `<nav class="nav-links"><a href="/app">Campaigns</a><a href="/app/billing">Billing</a><a href="/app/api">API</a>${user?.is_admin ? '<a href="/admin">Admin</a>' : ''}</nav>
       <div class="nav-cta"><span class="credits-pill" title="Credits never expire">${fmt(user.credits)} credits</span>
       <form method="post" action="/logout"><button class="btn ghost sm">Log out</button></form></div>`
    : `<nav class="nav-links"><a href="/#how">How it works</a><a href="/#features">Features</a><a href="/pricing">Pricing</a><a href="/tools/utm">UTM builder</a><a href="/#faq">FAQ</a><a href="/publishers">Publishers</a></nav>
       <div class="nav-cta">${user ? '<a class="btn sm" href="/app">Dashboard</a>' : '<a class="link" href="/login">Log in</a><a class="btn sm" href="/signup">Start free</a>'}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(title)} · Who Send You</title><meta name="description" content="Who Send You connects advertisers and independent publishers through a transparent referral traffic exchange.">
<meta name="theme-color" content="#0B1020"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Raleway:wght@500;600;700;800;900&family=Roboto:wght@400;500;600;700&display=swap" rel="stylesheet"><link rel="stylesheet" href="/styles.css"><link rel="icon" href="/favicon.svg"></head>
<body class="${app ? 'is-app' : ''}"><header class="topbar"><div class="wrap bar">${logo}${nav}</div></header>
${flash ? `<div class="wrap"><div class="flash">${h(flash)}</div></div>` : ''}
<main>${body}</main>
<script>(()=>{const ns=document.querySelectorAll('.reveal');if(!('IntersectionObserver' in window)){ns.forEach(n=>n.classList.add('shown'));return}const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('shown');io.unobserve(e.target)}}),{threshold:.12});ns.forEach(n=>io.observe(n))})();</script>
<footer class="footer"><div class="wrap foot">
<div>${logo}<p class="muted">A place where websites help one another grow.</p></div>
<div><h4>Product</h4><a href="/pricing">Pricing</a><a href="/tools/utm">UTM builder</a><a href="/app/api">API</a></div>
<div><h4>Company</h4><a href="/policy">Acceptable use</a><a href="/#faq">FAQ</a><a href="/policy">Policies and support</a></div>
</div><div class="wrap fine">© ${new Date().getFullYear()} Who Send You | Helping advertisers and publishers find the right connection.</div></footer>
</body></html>`;
}

export function pricingCards(user) {
  return `<div class="plans">${PLAN_ORDER.map((id) => {
    const p = PLANS[id];
    const current = user?.plan === id;
    const cta = id === 'free'
      ? (user ? '<span class="btn ghost full disabled">Included</span>' : '<a class="btn ghost full" href="/signup">Start free</a>')
      : user
        ? (current ? '<span class="btn ghost full disabled">Current plan</span>'
          : `<form method="post" action="/app/billing/checkout"><input type="hidden" name="plan" value="${id}"><button class="btn ${p.popular ? '' : 'ghost'} full">Choose ${h(p.name)}</button></form>`)
        : `<a class="btn ${p.popular ? '' : 'ghost'} full" href="/signup?plan=${id}">Choose ${h(p.name)}</a>`;
    return `<article class="plan ${p.popular ? 'popular' : ''}">
      ${p.popular ? '<span class="badge">Most popular</span>' : ''}
      <h3>${h(p.name)}</h3><p class="muted">${h(p.tagline)}</p>
      <p class="price"><strong>₹${fmt(p.price)}</strong><span>${p.price ? '/month' : ' forever'}</span></p>
      <p class="visits">≈ ${fmt(Math.round(p.credits / 10))}–${fmt(Math.round(p.credits / 2))} visits${p.oneTime ? '' : ' / month'}</p>
      ${cta}<ul class="ticks">${p.features.map((f) => `<li>${h(f)}</li>`).join('')}</ul></article>`;
  }).join('')}</div>
  <p class="center muted small">Visits per month depend on targeting: 2 credits per worldwide visit up to 10 for premium countries. Unused credits never expire and roll over.</p>`;
}

const geoTable = `<table class="table compact"><thead><tr><th>Targeting</th><th>Credits / visit</th></tr></thead><tbody>
${Object.values(GEOS).map((g) => `<tr><td>${h(g.label)}</td><td>${g.cost}</td></tr>`).join('')}</tbody></table>`;

export function home(user) {
  return layout({ title: 'Referral traffic exchange for growing websites', user, body: `
<section class="hero"><div class="wrap hero-grid">
  <div>
    <p class="eyebrow">A PLACE FOR WEBSITES TO GROW TOGETHER</p>
    <h1>Good websites<br>should <span class="hl">find each other.</span></h1>
    <p class="lead">Who Send You brings website owners and publishers together. Businesses can introduce their websites to new audiences. Publishers can earn from the space they make available.</p>
    <div class="row"><a class="btn lg" href="${user ? '/app/campaigns/new' : '/signup'}">I want more visitors</a><a class="btn ghost lg" href="/publishers">I have a website</a></div>
    <p class="muted small">Already have a website? <a href="/publishers">Become a publisher partner</a></p>
  </div>
  <div class="hero-card" aria-label="Who Send You platform preview">
    <div class="hc-head"><span>A website partnership</span><span class="dot live">How it works</span></div>
    <div class="hc-num"><strong>New audiences</strong><span>Advertisers meet publishers</span></div>
    <svg viewBox="0 0 300 90" class="spark" role="img" aria-label="Illustrative connection line"><polyline fill="none" stroke="var(--accent)" stroke-width="3" points="0,70 25,62 50,66 75,48 100,52 125,40 150,44 175,30 200,34 225,22 250,26 275,14 300,18"/></svg>
    <div class="hc-rows"><div><span>Advertisers</span><b>Share a website</b></div><div><span>Publishers</span><b>Share an audience</b></div><div><span>Who Send You</span><b>Brings them together</b></div></div>
    <p class="hc-note">Platform preview</p>
  </div>
  </div>
</div></section>

<section class="strip"><div class="wrap strip-row">
  <div><strong>01</strong><span>One campaign workspace</span></div>
  <div><strong>02</strong><span>Publisher-first inventory</span></div>
  <div><strong>03</strong><span>Referral visit tracking</span></div>
  <div><strong>04</strong><span>Transparent credit ledger</span></div>
</div></section>

<section class="section audience-section"><div class="wrap"><p class="eyebrow center">Choose your side</p><h2 class="center">One platform. Two ways to grow.</h2><div class="audience-cards"><article class="audience-card advertiser-card reveal"><span class="audience-label">FOR ADVERTISERS</span><h3>Want more people to discover your website?</h3><p>Tell us about your website, choose the audience you want to reach and follow the visits your campaign receives.</p><ul><li>Share the page you want people to visit</li><li>Set your campaign budget</li><li>See visits and campaign activity</li></ul><a class="text-link" href="/signup">Promote my website ↗</a></article><article class="audience-card publisher-card reveal"><span class="audience-label">FOR PUBLISHERS</span><h3>Have a website people already visit?</h3><p>Make selected space available for useful website recommendations and earn from your audience through approved placements.</p><ul><li>Tell us about your website</li><li>Choose suitable placement space</li><li>Follow activity and earnings</li></ul><a class="text-link" href="/publishers">Become a publisher ↗</a></article></div></div></section>

<section id="how" class="section"><div class="wrap">
  <p class="eyebrow center">How it works</p><h2 class="center">Two sides. One simple idea.</h2>
  <div class="steps">
    <div class="step"><span class="n">1</span><h3>For advertisers</h3><p>Share the page you want people to visit and tell us who you hope to reach.</p></div>
    <div class="step"><span class="n">2</span><h3>For publishers</h3><p>Tell us about your website and audience. We review your application before your space is included.</p></div>
    <div class="step"><span class="n">3</span><h3>Grow together</h3><p>Follow activity through clear reports. Advertisers see visits and publishers see placement activity.</p></div>
  </div>
</div></section>

<section class="section"><div class="wrap narrow center">
  <p class="eyebrow">Our business objective</p>
  <h2>The web works better when it works together.</h2>
  <p class="lead center">Who Send You is building a website partnership marketplace. Our aim is to help businesses introduce their websites to new audiences, while helping publishers earn from relevant recommendations shown on their sites.</p>
  <p class="muted">We are growing the publisher community step by step. Campaign availability depends on approved websites and available space. We do not promise instant or guaranteed visitor numbers.</p>
</div></section>

<section id="features" class="section alt"><div class="wrap">
  <p class="eyebrow center">Features</p><h2 class="center">A better way for websites to support one another</h2>
  <div class="features">
    <div class="feat"><h3>Real websites</h3><p>We work with website owners and review each partner before their space is included.</p></div>
    <div class="feat"><h3>Clear expectations</h3><p>You can see what is requested, what is available and what has actually happened.</p></div>
    <div class="feat"><h3>Fair for both sides</h3><p>Advertisers get a clear way to reach people. Publishers get a way to make use of their website space.</p></div>
    <div class="feat"><h3>Your website stays yours</h3><p>Publishers decide whether to apply and which placements they are comfortable offering.</p></div>
    <div class="feat"><h3>Simple reporting</h3><p>Both sides can follow campaign and placement activity in one place.</p></div>
    <div class="feat"><h3>A growing community</h3><p>Join independent websites building new connections across the web.</p></div>
  </div>
</div></section>

<section class="section"><div class="wrap">
  <p class="eyebrow center">Simple INR pricing</p><h2 class="center">Choose the scale that fits your growth.</h2>
  ${pricingCards(user)}
</div></section>

<section id="faq" class="section alt"><div class="wrap narrow">
  <h2 class="center">Questions, answered straight</h2>
  ${faq.map(([q, a]) => `<details class="faq"><summary>${h(q)}</summary><p>${a}</p></details>`).join('')}
</div></section>

<section class="section cta"><div class="wrap center">
  <h2>Let more people discover great websites.</h2>
  <p class="lead">Whether you have a website to promote or an audience to share, there is a place for you here.</p>
  <a class="btn lg" href="${user ? '/app/campaigns/new' : '/signup'}">I am an advertiser</a>
</div></section>` });
}

const faq = [
  ['Where does campaign traffic come from?', 'From participating publisher websites that have been reviewed and approved. Availability depends on the active publisher network.'],
  ['Is this organic search traffic?', 'No. This is paid campaign traffic, not organic search traffic. It is tagged as paid activity in your analytics and is not represented as an SEO service.'],
  ['How is delivery measured?', 'Campaign tracking links record visits and apply validation rules. Only visits that meet the published billing rules should be counted as delivered.'],
  ['What does "no credit limits" mean?', 'Credits never expire, unused credits always roll over, and every plan can top up at any time. Daily volume is capped by your plan so campaigns stay healthy.'],
  ['Are all campaign destinations accepted?', 'Campaign destinations are reviewed before launch. Pages that promote misleading claims, prohibited content or activity that violates advertising policies are not accepted.'],
  ['How do I cancel?', 'From the billing page, at any time. You keep your remaining credits.'],
];

export function pricingPage(user) {
  return layout({ title: 'Pricing', user, body: `<section class="section"><div class="wrap">
    <p class="eyebrow center">Pricing</p><h1 class="center">Pay for clicks that count</h1>
    <p class="lead center">Straightforward monthly plans, billed in Indian rupees. Credits are used only for eligible, verified referral visits.</p>
    ${pricingCards(user)}
    <div class="two-col">
      <div><h3>Credits per visit</h3>${geoTable}</div>
      <div><h3>Compare plans</h3><table class="table compact"><thead><tr><th></th>${PLAN_ORDER.map((id) => `<th>${PLANS[id].name}</th>`).join('')}</tr></thead><tbody>
        <tr><td>Campaigns</td>${PLAN_ORDER.map((id) => `<td>${fmt(PLANS[id].maxCampaigns)}</td>`).join('')}</tr>
        <tr><td>Max visits / day</td>${PLAN_ORDER.map((id) => `<td>${fmt(PLANS[id].maxDaily)}</td>`).join('')}</tr>
        <tr><td>Premium geos</td>${PLAN_ORDER.map((id) => `<td>${PLANS[id].geos.includes('tier1') ? '✓' : '–'}</td>`).join('')}</tr>
        <tr><td>CSV export</td>${PLAN_ORDER.map((id) => `<td>${PLANS[id].export ? '✓' : '–'}</td>`).join('')}</tr>
        <tr><td>API</td>${PLAN_ORDER.map((id) => `<td>${PLANS[id].api ? '✓' : '–'}</td>`).join('')}</tr>
      </tbody></table></div>
    </div></div></section>` });
}

const googleIcon = `<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

export function authPage({ mode, error = '', values = {}, next = '', google = false }) {
  const signup = mode === 'signup';
  return layout({ title: signup ? 'Create account' : 'Log in', body: `<section class="section"><div class="auth card">
    <h1>${signup ? 'Create your account' : 'Welcome back'}</h1>
    <p class="muted">${signup ? 'Includes 2,500 free credits. No card needed.' : 'Log in to manage your campaigns.'}</p>
    ${error ? `<p class="error">${h(error)}</p>` : ''}
    ${google ? `<a class="btn ghost full google-btn" href="/auth/google${next ? '?next=' + encodeURIComponent(next) : ''}">${googleIcon}<span>Continue with Google</span></a>
    <p class="divider"><span>or ${signup ? 'sign up' : 'log in'} with email</span></p>` : ''}
    ${signup ? '<p class="muted small">We email you a confirmation link. Your account is created once you click it.</p>' : ''}
    <form method="post" class="form">
      <input type="hidden" name="next" value="${h(next)}">
      ${signup ? `<label>Name<input name="name" required maxlength="80" value="${h(values.name)}" autocomplete="name"></label>` : ''}
      <label>Email<input name="email" type="email" required value="${h(values.email)}" autocomplete="email"></label>
      <label>Password<input name="password" type="password" required minlength="${signup ? 8 : 1}" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
      ${signup ? '<label class="check"><input type="checkbox" name="agree" required> I agree to the <a href="/policy" target="_blank">acceptable use policy</a></label>' : ''}
      <button class="btn full">${signup ? 'Send confirmation email' : 'Log in'}</button>
    </form>
    <p class="muted small center">${signup ? 'Have an account? <a href="/login">Log in</a>' : 'New here? <a href="/signup">Create an account</a>'}</p>
  </div></section>` });
}

export function checkInboxPage({ email, mailOn }) {
  return layout({ title: 'Check your inbox', body: `<section class="section"><div class="auth card">
    <h1>Check your inbox</h1>
    <p>We sent a confirmation link to <b>${h(email)}</b>. Click it to create your account. The link expires in 24 hours.</p>
    <p class="muted small">If the email has not arrived, check your promotions or junk folder. You can <a href="/signup">request a new confirmation email</a> after a minute.</p>
    ${mailOn ? '' : '<div class="note">Email sending is not set up on this server (no SMTP_HOST in .env), so the link was printed in the server terminal instead of being emailed.</div>'}
  </div></section>` });
}

// Rows of landing page URL + daily visits, with add/remove buttons.
function pagesEditor(rows) {
  const list = rows.length ? rows : [{ url: '', daily_visits: '' }];
  const row = (r) => `<div class="page-row"><input name="page_url" value="${h(r.url)}" placeholder="https://example.com/product or /product" aria-label="Landing page URL">
    <input name="page_visits" type="number" min="1" value="${h(r.daily_visits ?? '')}" placeholder="Visits/day" aria-label="Daily visits for this page">
    <button type="button" class="btn ghost sm" data-remove aria-label="Remove this landing page">✕</button></div>`;
  return `<div class="pages-list" data-pages>${list.map(row).join('')}</div>
    <button type="button" class="btn ghost sm" data-add-page>+ Add landing page</button>
    <template data-page-tpl>${row({ url: '', daily_visits: '' })}</template>
    <script>(()=>{const s=document.currentScript.parentElement;const list=s.querySelector('[data-pages]');const tpl=s.querySelector('[data-page-tpl]');
    s.querySelector('[data-add-page]').onclick=()=>{if(list.children.length>=20)return;list.appendChild(tpl.content.cloneNode(true));list.lastElementChild.querySelector('input').focus()};
    list.addEventListener('click',e=>{const b=e.target.closest('[data-remove]');if(!b)return;const r=b.closest('.page-row');if(list.children.length>1)r.remove();else r.querySelectorAll('input').forEach(i=>i.value='')})})();</script>`;
}
const formPages = (v) => {
  const urls = [].concat(v.page_url ?? []), visits = [].concat(v.page_visits ?? []);
  return urls.map((u, i) => ({ url: u, daily_visits: visits[i] ?? '' }));
};

const statusLabel = { pending: 'In review', active: 'Running', paused: 'Paused', rejected: 'Rejected', out_of_credits: 'Out of credits' };
const statusChip = (s) => `<span class="chip s-${s}">${statusLabel[s] || s}</span>`;

export function dashboard(user, campaigns, totals, flash) {
  const p = plan(user.plan);
  return layout({ title: 'Campaigns', user, app: true, flash, body: `<section class="section tight"><div class="wrap">
    <div class="head-row"><div><h1>Campaigns</h1><p class="muted">${h(p.name)} plan · ${fmt(campaigns.length)} of ${fmt(p.maxCampaigns)} campaigns</p></div>
    <a class="btn" href="/app/campaigns/new">New campaign</a></div>
    <div class="kpis">
      <div class="kpi"><span>Credits</span><strong>${fmt(user.credits)}</strong></div>
      <div class="kpi"><span>Valid visits today</span><strong>${fmt(totals.today)}</strong></div>
      <div class="kpi"><span>Valid visits, 30 days</span><strong>${fmt(totals.month)}</strong></div>
      <div class="kpi"><span>Rejected, 30 days</span><strong>${fmt(totals.rejected)}</strong></div>
    </div>
    ${campaigns.length ? `<table class="table"><thead><tr><th>Campaign</th><th>Status</th><th>Targeting</th><th>Today</th><th>Daily range</th><th></th></tr></thead><tbody>
      ${campaigns.map((c) => `<tr><td><a href="/app/campaigns/${c.id}"><b>${h(c.name)}</b></a><div class="muted small trunc">${h(c.url)}</div></td>
      <td>${statusChip(c.status)}</td><td>${h(GEOS[c.geo]?.label)}<div class="muted small">${h(c.device)} · ${c.credits_per_visit} cr/visit</div></td>
      <td>${fmt(c.today)} / ${fmt(c.target)}</td><td>${fmt(c.daily_min)}–${fmt(c.daily_max)}</td><td><a class="link" href="/app/campaigns/${c.id}">Open →</a></td></tr>`).join('')}
    </tbody></table>` : `<div class="empty card"><h3>No campaigns yet</h3><p class="muted">Create one and it goes to review. Most reviews finish within a few hours.</p><a class="btn" href="/app/campaigns/new">Create a campaign</a></div>`}
  </div></section>` });
}

export function campaignForm(user, { error = '', v = {} } = {}) {
  const p = plan(user.plan);
  return layout({ title: 'New campaign', user, app: true, body: `<section class="section tight"><div class="wrap narrow">
    <a class="link small" href="/app">← Campaigns</a><h1>New campaign</h1>
    ${error ? `<p class="error">${h(error)}</p>` : ''}
    <form method="post" action="/app/campaigns" class="form card">
      <label>Campaign name<input name="name" required maxlength="80" value="${h(v.name)}" placeholder="Spring launch"></label>
      <label>Website URL<input name="url" type="url" required value="${h(v.url)}" placeholder="https://example.com/"></label>
      <div class="grid2">
        <label>Geo group<select name="geo">${Object.entries(GEOS).map(([k, g]) => `<option value="${k}" ${v.geo === k ? 'selected' : ''} ${p.geos.includes(k) ? '' : 'disabled'}>${h(g.label)} · ${g.cost} cr/visit${p.geos.includes(k) ? '' : ' (upgrade)'}</option>`).join('')}</select></label>
        <label>Device<select name="device"><option value="all">Desktop + mobile</option><option value="desktop" ${v.device === 'desktop' ? 'selected' : ''}>Desktop only</option><option value="mobile" ${v.device === 'mobile' ? 'selected' : ''}>Mobile only</option></select></label>
      </div>
      <label>Only these countries <span class="muted">(optional, ISO codes from the group, comma-separated)</span><input name="countries" value="${h(v.countries)}" placeholder="US, GB"></label>
      <div class="grid2">
        <label>Daily minimum<input name="daily_min" type="number" min="10" max="${p.maxDaily}" required value="${h(v.daily_min ?? Math.min(3000, p.maxDaily))}"></label>
        <label>Daily maximum<input name="daily_max" type="number" min="10" max="${p.maxDaily}" required value="${h(v.daily_max ?? Math.min(10000, p.maxDaily))}"></label>
      </div>
      <p class="muted small">Each day gets its own target inside this range. Your plan allows up to ${fmt(p.maxDaily)} visits a day.</p>
      <fieldset class="plain"><legend><b>Landing pages</b> <span class="muted">(optional)</span></legend>
        <p class="muted small">Choose which pages of your website visitors land on and how many visits a day each should get. Leave a page's visits blank to give it an even share of the rest. With no landing pages, all visitors go to the website URL.</p>
        ${pagesEditor(formPages(v))}
      </fieldset>
      <label class="check"><input type="checkbox" name="noads" required> My landing page doesn't show pay-per-click or pay-per-impression ads</label>
      <button class="btn">${user.is_admin ? 'Launch campaign' : 'Submit for review'}</button>
    </form></div></section>` });
}

function barChart(stats) {
  const max = Math.max(10, ...stats.map((s) => s.valid + s.invalid));
  const w = 640, hgt = 180, bw = w / stats.length;
  const bars = stats.map((s, i) => {
    const vh = (s.valid / max) * (hgt - 24), ih = (s.invalid / max) * (hgt - 24);
    const x = i * bw + 4;
    return `<g><title>${s.day}: ${s.valid} valid, ${s.invalid} rejected</title>
      <rect x="${x}" y="${hgt - 20 - vh}" width="${bw - 8}" height="${vh}" rx="3" class="b-valid"/>
      <rect x="${x}" y="${hgt - 20 - vh - ih}" width="${bw - 8}" height="${ih}" rx="3" class="b-invalid"/>
      ${i % 2 === 0 ? `<text x="${x + (bw - 8) / 2}" y="${hgt - 4}" text-anchor="middle">${s.day.slice(5)}</text>` : ''}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${w} ${hgt}" class="chart" role="img" aria-label="Visits over the last 14 days">${bars}</svg>
    <p class="legend"><span class="sw valid"></span>Valid (charged) <span class="sw invalid"></span>Rejected (free)</p>`;
}

const listBlock = (title, rows, empty) => `<div class="card"><h3>${title}</h3>${rows.length
  ? `<ul class="bars">${rows.map((r) => `<li><span>${h(r.k)}</span><b>${fmt(r.n)}</b></li>`).join('')}</ul>` : `<p class="muted small">${empty}</p>`}</div>`;

export function campaignPage(user, c, { stats, countries, devices, reasons, target, link, flash, pages, error, publicBase }) {
  const p = plan(user.plan);
  const delivered = stats.at(-1).valid;
  const actions = {
    active: `<form method="post" action="/app/campaigns/${c.id}/pause"><button class="btn ghost">Pause</button></form>`,
    paused: `<form method="post" action="/app/campaigns/${c.id}/resume"><button class="btn">Resume</button></form>`,
    out_of_credits: `<a class="btn" href="/app/billing">Add credits</a>`,
  }[c.status] || '';
  return layout({ title: c.name, user, app: true, flash, body: `<section class="section tight"><div class="wrap">
    <a class="link small" href="/app">← Campaigns</a>
    <div class="head-row"><div><h1>${h(c.name)} ${statusChip(c.status)}</h1><p class="muted trunc"><a href="${h(c.url)}" target="_blank" rel="noopener">${h(c.url)}</a></p></div>
    <div class="row">${actions}${p.export ? `<a class="btn ghost" href="/app/campaigns/${c.id}/export.csv">Export CSV</a>` : ''}</div></div>
    ${error ? `<p class="error">${h(error)}</p>` : ''}
    ${c.status === 'pending' ? (user.is_admin
      ? `<div class="note row" style="justify-content:space-between;align-items:center"><span>This campaign is waiting for landing page review. You're an admin, so you can approve it now.</span>
         <form method="post" action="/admin/campaigns/${c.id}/approve"><input type="hidden" name="back" value="campaign"><button class="btn sm">Approve and start</button></form></div>`
      : '<div class="note">This campaign is waiting for landing page review by our team. Nothing is delivered or charged until it is approved. You\'ll see it switch to Running here.</div>') : ''}
    ${c.status === 'active' && stats.every((s) => !s.valid && !s.invalid) ? launchChecklist(user, c, link, publicBase) : ''}
    ${c.status === 'rejected' ? `<div class="note bad">Rejected: ${h(c.review_note || 'see acceptable use policy')}</div>` : ''}
    <div class="kpis">
      <div class="kpi"><span>Today</span><strong>${fmt(delivered)} <small>/ ${fmt(target)}</small></strong><div class="meter"><i style="width:${Math.min(100, (delivered / Math.max(1, target)) * 100).toFixed(1)}%"></i></div></div>
      <div class="kpi"><span>Daily range</span><strong>${fmt(c.daily_min)}–${fmt(c.daily_max)}</strong></div>
      <div class="kpi"><span>Cost</span><strong>${c.credits_per_visit} <small>credits / visit</small></strong></div>
      <div class="kpi"><span>Spent, 14 days</span><strong>${fmt(stats.reduce((a, s) => a + s.credits, 0))}</strong></div>
    </div>
    <div class="card">${barChart(stats)}</div>
    <div class="grid3">${listBlock('Countries, 30 days', countries, 'No visits yet.')}${listBlock('Devices, 30 days', devices, 'No visits yet.')}${listBlock('Rejection reasons', reasons, 'Nothing rejected.')}</div>
    <div class="card" id="pages"><h3>Landing pages today</h3>
      <table class="table compact"><thead><tr><th>Page</th><th>Visits today</th><th>Daily visits</th></tr></thead><tbody>
      ${pages.map((pg) => `<tr><td class="trunc"><a href="${h(pg.url)}" target="_blank" rel="noopener">${h(pg.url)}</a></td><td>${fmt(pg.today)}</td><td>${pg.daily_visits ? fmt(pg.daily_visits) : '<span class="muted">even share</span>'}</td></tr>`).join('')}
      </tbody></table>
      <details><summary><b>Edit landing pages</b></summary>
        <form method="post" action="/app/campaigns/${c.id}/pages" class="form">
          <p class="muted small">Pages must be on ${h(new URL(c.url).hostname)}.${user.is_admin ? '' : ' Adding a new page sends the campaign back to review.'}</p>
          ${pagesEditor(pages.map((pg) => ({ url: pg.url, daily_visits: pg.daily_visits ?? '' })))}
          <button class="btn">Save landing pages</button>
        </form></details></div>
    <div class="card"><h3>Tracking link</h3><p class="muted small">Every visit is routed through this link, checked, then forwarded to your page with UTM tags. Visits that reach your page any other way are not counted.</p>
      <code class="codeblock">${h(link)}</code></div>
    <details class="card"><summary><b>Edit daily range</b></summary>
      <form method="post" action="/app/campaigns/${c.id}/range" class="form inline">
        <label>Min<input name="daily_min" type="number" min="10" max="${p.maxDaily}" value="${c.daily_min}"></label>
        <label>Max<input name="daily_max" type="number" min="10" max="${p.maxDaily}" value="${c.daily_max}"></label>
        <button class="btn">Save</button></form></details>
    <form method="post" action="/app/campaigns/${c.id}/delete" onsubmit="return confirm('Delete this campaign and its report? This cannot be undone.')"><button class="btn danger sm">Delete campaign</button></form>
  </div></section>` });
}

function launchChecklist(user, c, link, publicBase) {
  const countries = c.countries || (GEOS[c.geo]?.countries.join(',') || 'any');
  if (!user.is_admin) return '<div class="note ok">Approved and running. Visitors start arriving as our ad placements go live; this page updates with every click.</div>';
  return `<div class="card"><h3>Start sending visitors</h3>
    <p class="muted small">This campaign is running but no one has clicked yet. Visitors come from an ad campaign you run on an ad network, pointed at the tracking link below.</p>
    ${publicBase ? '' : '<div class="note bad"><b>Your tracking link is on localhost.</b> Ad networks and real visitors can\'t reach your computer. Deploy Who Send You to a public server (e.g. Render, Railway, a VPS), set BASE_URL in .env to its https address, and use that tracking link.</div>'}
    <ol class="checklist">
      <li>Open an advertiser account on a network such as Google Ads, Meta Ads, Taboola, PropellerAds or Adsterra and add funds.</li>
      <li>Create a campaign with destination URL <code>${h(link)}</code></li>
      <li>Target countries <b>${h(countries)}</b>, device <b>${h(c.device)}</b>, and set the daily budget for about <b>${fmt(c.daily_max)}</b> clicks a day at that network's cost per click.</li>
      <li>Click the tracking link yourself once: it should land on your page and show up here as 1 visit.</li>
    </ol></div>`;
}

export function billingPage(user, { ledger, payments, stripeOn, devMode, flash }) {
  return layout({ title: 'Billing', user, app: true, flash, body: `<section class="section tight"><div class="wrap">
    <h1>Billing</h1><p class="muted">You're on <b>${h(plan(user.plan).name)}</b> with <b>${fmt(user.credits)}</b> credits. Credits never expire.</p>
    ${devMode ? '<div class="note">Test mode: Stripe is not configured, so choosing a plan adds its credits instantly with no payment. Set STRIPE_SECRET_KEY to take real payments.</div>' : ''}
    ${!stripeOn && !devMode ? '<div class="note bad">Payments are not configured on this server.</div>' : ''}
    ${pricingCards(user)}
    <div class="two-col">
      <div class="card"><h3>Credit history</h3><table class="table compact"><tbody>${ledger.map((l) => `<tr><td>${date(l.ts)}</td><td>${h(l.reason)}</td><td class="num ${l.delta < 0 ? 'neg' : 'pos'}">${l.delta > 0 ? '+' : ''}${fmt(l.delta)}</td></tr>`).join('') || '<tr><td class="muted">Nothing yet</td></tr>'}</tbody></table>
      <p class="muted small">Per-visit charges are shown on each campaign's report.</p></div>
      <div class="card"><h3>Payments</h3><table class="table compact"><tbody>${payments.map((p) => `<tr><td>${date(p.ts)}</td><td>${h(PLANS[p.plan]?.name)}</td><td>${p.mode === 'test' ? 'test' : '₹' + (p.amount_cents / 100).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td></tr>`).join('') || '<tr><td class="muted">No payments yet</td></tr>'}</tbody></table></div>
    </div></div></section>` });
}

export function apiPage(user, base) {
  const p = plan(user.plan);
  return layout({ title: 'API', user, app: true, body: `<section class="section tight"><div class="wrap narrow">
    <h1>REST API</h1>
    ${p.api ? `<p>Your key. Keep it secret.</p><code class="codeblock">${h(user.api_key)}</code>` : '<div class="note">The API is included on Growth and Agency. <a href="/app/billing">Upgrade</a></div>'}
    <h3>Endpoints</h3>
    <pre class="codeblock">GET  ${h(base)}/api/v1/me
GET  ${h(base)}/api/v1/campaigns
GET  ${h(base)}/api/v1/campaigns/:id/stats
POST ${h(base)}/api/v1/campaigns/:id/pause
POST ${h(base)}/api/v1/campaigns/:id/resume

curl -H "Authorization: Bearer YOUR_KEY" ${h(base)}/api/v1/campaigns</pre>
  </div></section>` });
}

export function adminPage(user, { pending, campaigns, users, link, publisherApplications = [], publisherScript = '', adsterraConfigured = false, providerStatus = '' }) {
  return layout({ title: 'Admin', user, app: true, body: `<section class="section tight"><div class="wrap">
    <h1>Admin</h1>
    <h2>Landing page review <span class="muted">(${pending.length})</span></h2>
    ${pending.length ? pending.map((c) => `<div class="card review">
      <div><b>${h(c.name)}</b> <span class="muted">by ${h(c.email)}</span><div><a href="${h(c.url)}" target="_blank" rel="noopener noreferrer">${h(c.url)}</a></div>
      <div class="muted small">${h(GEOS[c.geo]?.label)} · ${h(c.device)} · ${fmt(c.daily_min)}–${fmt(c.daily_max)}/day</div>
      ${c.pages?.length ? `<div class="small">Landing pages: ${c.pages.map((pg) => `<div><a href="${h(pg.url)}" target="_blank" rel="noopener noreferrer">${h(pg.url)}</a>${pg.daily_visits ? ` <span class="muted">· ${fmt(pg.daily_visits)}/day</span>` : ''}</div>`).join('')}</div>` : ''}</div>
      <div class="row"><form method="post" action="/admin/campaigns/${c.id}/approve"><button class="btn sm">Approve</button></form>
      <form method="post" action="/admin/campaigns/${c.id}/reject" class="row"><input name="note" placeholder="Reason" required><button class="btn danger sm">Reject</button></form></div></div>`).join('')
      : '<p class="muted">Nothing waiting.</p>'}
    <h2>Running campaigns</h2>
    <p class="muted small">Use each tracking link as the destination URL of the matching campaign in your ad-network accounts.</p>
    <table class="table compact"><thead><tr><th>Campaign</th><th>Owner</th><th>Geo / device</th><th>Range</th><th>Tracking link</th></tr></thead><tbody>
    ${campaigns.map((c) => `<tr><td>${h(c.name)} ${statusChip(c.status)}</td><td>${h(c.email)}</td><td>${h(c.geo)} · ${h(c.device)}${c.countries ? ' · ' + h(c.countries) : ''}</td><td>${fmt(c.daily_min)}–${fmt(c.daily_max)}</td><td><code>${h(link(c.slug))}</code></td></tr>`).join('') || '<tr><td class="muted">None</td></tr>'}
    </tbody></table>
    <h2>Traffic supplier connection</h2>
    <div class="card">
      <div><b>Adsterra advertiser network</b> <span class="chip">${adsterraConfigured ? 'API key configured' : 'Not connected'}</span></div>
      <p class="muted small">Connect your own Adsterra advertiser account. Your customers will buy credits from Who Send You; supplier spend is paid from your business's Adsterra balance.</p>
      ${providerStatus === 'connected' ? '<p class="small">API connection successful. The platform can read your advertiser campaign inventory.</p>' : ''}
      ${providerStatus === 'missing_key' ? '<p class="small">Add ADSTERRA_API_KEY in your hosting environment first.</p>' : ''}
      ${providerStatus === 'error' ? '<p class="small">Connection failed. Check that the API key is active and the supplier account has API access.</p>' : ''}
      <form method="post" action="/admin/providers/adsterra/check"><button class="btn sm" ${adsterraConfigured ? '' : 'disabled'}>Test Adsterra connection</button></form>
      <p class="muted small">Setup: create an Adsterra Advertiser account, generate an API token in Settings → API, then add it to Hostinger as ADSTERRA_API_KEY. Never paste the token into the website or GitHub.</p>
      <p class="small"><a href="https://adsterra.com/advertisers/" target="_blank" rel="noopener noreferrer">Create advertiser account</a> · <a href="https://adsterra.com/api/" target="_blank" rel="noopener noreferrer">API documentation</a></p>
    </div>
    <h2>Publisher network applications <span class="muted">(${publisherApplications.length})</span></h2>
    <p class="muted small">Review prospective publisher websites before adding them to the traffic supply network. Approval records interest only; a site must still pass placement, traffic-quality and integration checks before it can receive campaigns.</p>
    ${publisherApplications.length ? publisherApplications.map((p) => `<div class="card review">
      <div><b>${h(p.name)}</b> <span class="chip">${h(p.status)}</span><div>${h(p.email)} · <a href="${h(p.website)}" target="_blank" rel="noopener noreferrer">${h(p.website)}</a></div>
      <div class="muted small">Monthly visitors: ${h(p.monthly_visitors || 'Not provided')} · Sources: ${h(p.traffic_sources || 'Not provided')}</div>
      ${p.notes ? `<p class="small">${h(p.notes)}</p>` : ''}${p.status === 'approved' && p.publisher_key ? `<p class="small">Publisher placement code (share with the approved publisher):</p><code class="codeblock">&lt;script async src=&quot;${h(publisherScript)}&quot; data-key=&quot;${h(p.publisher_key)}&quot;&gt;&lt;/script&gt;</code>` : ''}</div>
      ${p.status === 'pending' ? `<div class="row"><form method="post" action="/admin/publishers/${p.id}/approve"><button class="btn sm">Approve application</button></form>
      <form method="post" action="/admin/publishers/${p.id}/reject"><button class="btn danger sm">Reject</button></form></div>` : ''}
    </div>`).join('') : '<p class="muted">No publisher applications yet.</p>'}
    <h2>Users</h2>
    <table class="table compact"><thead><tr><th>User</th><th>Plan</th><th>Credits</th><th>Adjust</th></tr></thead><tbody>
    ${users.map((u) => `<tr><td>${h(u.name)}<div class="muted small">${h(u.email)}</div></td><td>${h(plan(u.plan).name)}</td><td>${fmt(u.credits)}</td>
      <td><form method="post" action="/admin/users/${u.id}/credits" class="row"><input name="delta" type="number" required placeholder="±credits" style="width:8rem"><input name="reason" placeholder="Reason" required><button class="btn ghost sm">Apply</button></form></td></tr>`).join('')}
    </tbody></table>
  </div></section>` });
}

export function utmPage(user) {
  return layout({ title: 'Free UTM builder', user, body: `<section class="section"><div class="wrap narrow">
    <p class="eyebrow">Free tool</p><h1>UTM link builder</h1><p class="lead">Tag any link so GA4 shows exactly where its visitors came from.</p>
    <form class="form card" id="utm" onsubmit="return false">
      <label>Page URL<input id="u" type="url" placeholder="https://example.com/page" required></label>
      <div class="grid2"><label>utm_source<input id="s" placeholder="newsletter"></label><label>utm_medium<input id="m" placeholder="email"></label></div>
      <div class="grid2"><label>utm_campaign<input id="c" placeholder="spring_launch"></label><label>utm_content <span class="muted">(optional)</span><input id="t"></label></div>
      <label>Result<code class="codeblock" id="out">Enter a URL above</code></label>
      <button class="btn" id="copy" type="button">Copy link</button>
    </form>
    <script>
      const $=id=>document.getElementById(id);const f=$('utm');
      function build(){try{const u=new URL($('u').value);[['utm_source','s'],['utm_medium','m'],['utm_campaign','c'],['utm_content','t']].forEach(([k,i])=>{const v=$(i).value.trim();v?u.searchParams.set(k,v):u.searchParams.delete(k)});$('out').textContent=u.toString()}catch{$('out').textContent='Enter a full URL, starting with https://'}}
      f.addEventListener('input',build);$('copy').onclick=()=>{navigator.clipboard.writeText($('out').textContent);$('copy').textContent='Copied'};
    </script></div></section>` });
}

export function policyPage(user) {
  return layout({ title: 'Acceptable use', user, body: `<section class="section"><div class="wrap narrow prose">
    <h1>Acceptable use policy</h1>
    <p>Who Send You is a publisher-powered referral traffic exchange connecting advertisers with approved publisher websites. To protect customers, publishers and audiences, campaign destinations are reviewed and campaigns are declined when they:</p>
    <ul><li>show pay-per-click or pay-per-impression ads (AdSense, Ezoic, Mediavine and similar);</li>
    <li>try to fake searches, search-result clicks, map directions, reviews, votes or social media activity;</li>
    <li>aim to make an audience look bigger to investors, buyers, advertisers or sponsors;</li>
    <li>host malware, phishing, scams, adult content, hidden links or forced downloads;</li>
    <li>break the law where the visitors are.</li></ul>
    <h2>What we promise</h2>
    <p>We do not sell automated visits, fabricated engagement or search-ranking manipulation. Tracked visits are checked against campaign rules, and invalid activity is excluded from billable delivery. All traffic is represented as paid campaign activity.</p>
    <h2>Refunds</h2><p>Unused credits from paid plans can be refunded within 30 days of purchase. Delivered visits cannot.</p>
  </div></section>` });
}

export const notFound = (user) => layout({ title: 'Not found', user, body: '<section class="section"><div class="wrap center"><h1>Page not found</h1><p><a class="btn" href="/">Go home</a></p></div></section>' });


export function publisherPage(user, { error = '', success = false } = {}) {
  return layout({ title: 'Become a traffic publisher', user, body: `<section class="section"><div class="wrap narrow">
    <p class="eyebrow">Who Send You supply network</p><h1>Your audience is valuable. Make more of your website.</h1>
    <p class="lead">Join Who Send You as a publisher. Tell us about your website, the people who visit and the space you could make available for useful website recommendations. We review every application before anything goes live.</p>
    ${success ? '<div class="flash">Your publisher application has been received. Our team will review your website.</div>' : ''}
    ${error ? `<p class="error">${h(error)}</p>` : ''}
    <form class="form card" method="post" action="/publishers/apply">
      <label>Your name<input name="name" required maxlength="100"></label>
      <label>Business email<input name="email" type="email" required maxlength="200"></label>
      <label>Website URL<input name="website" type="url" placeholder="https://example.com" required></label>
      <label>Approximate monthly visitors<select name="monthly_visitors" required><option value="">Select a range</option><option>Under 10,000</option><option>10,000–50,000</option><option>50,000–100,000</option><option>100,000–500,000</option><option>500,000–1 million</option><option>1 million+</option></select></label>
      <label>How do you get your visitors?<select name="traffic_sources" required><option value="">Select primary source</option><option>Organic search</option><option>Social media</option><option>Direct / email</option><option>Paid advertising</option><option>Mixed sources</option></select></label>
      <label>Tell us about your readers and your website<textarea name="notes" rows="4" maxlength="1000" placeholder="What is your website about? Where do your visitors come from? Where could a recommendation appear?"></textarea></label>
      <button class="btn full">Send my website for review</button>
    </form>
  </div></section>` });
}
