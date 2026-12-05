# Who Sent You?

A bulk website traffic delivery platform foundation. Customers create campaigns, select targeting and delivery ranges, and monitor tracked visits. Traffic can reach campaigns through approved publisher placements or external paid-media sources. The platform records, validates and reports qualifying visits; traffic volume depends on connected and active supply.

## Run it

Needs Node.js 24 or newer (uses the built-in `node:sqlite`).

```
npm install
cp .env.example .env   # optional
npm start              # http://localhost:3000
```

The first account you create is the admin.

## Sign-in

- **Email sign-up is verified.** A sign-up only creates the account after the person clicks the link emailed to them (valid 24 hours, single use). Production email uses the Brevo transactional email API over HTTPS. Set `BREVO_API_KEY` and `MAIL_FROM` in your hosting provider's Production environment. In Brevo, create an API key and verify/authenticate the sender domain before sending. Gmail App Passwords and SMTP credentials are not used. Verification links and API keys are never printed to server logs. Local development logs only a generic notice when email is not configured.
- **Google sign-in.** Create an OAuth client ID (Web application) in Google Cloud Console, add
  `<BASE_URL>/auth/google/callback` as an authorized redirect URI, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
  The "Continue with Google" button appears once both are set. A Google account with the same email as an existing account signs into it.

## Publisher supply network

- Prospective publishers apply at `/publishers` with their website, estimated monthly visitors and traffic-source details.
- Admins review applications at `/admin`. Approving an application issues a publisher placement key and reveals an embed snippet.
- The publisher installs the supplied `publisher.js` snippet on an approved website. The widget requests a relevant active campaign and displays a clearly labelled sponsored placement.
- A visitor who chooses to click is sent through the campaign tracking route. Existing geo/device checks, duplicate filtering, daily limits and credit accounting apply.
- An approved application is not the same as a live publisher integration. Real delivery starts only after the publisher installs the snippet on a site with genuine audience traffic. The network grows as more publishers are approved and integrated.

This is the first-party publisher placement foundation. It does not create visitors by itself, guarantee volume, or turn impressions into visits. External ad-network buying is still a separate supply channel and must use real provider accounts and budgets.

## Landing pages

A campaign has a website URL and up to 20 landing pages on that website, each with an optional number of visits per day.
Visitors to the tracking link are split across pages in proportion to those numbers and a page stops at its own number;
pages left blank share the rest. With no landing pages, everyone goes to the website URL.
Adding a new landing page to an approved campaign sends it back to review (not for admins).

## How delivery works

1. A customer creates a campaign: landing page, geo group, device, daily range (e.g. 3,000–10,000).
2. An admin reviews the landing page at `/admin` (or with **Approve and start** on the campaign page) and approves it. Campaigns created by an admin go live at once.
3. The admin creates a matching campaign on an ad network (native, display or pop-under:
   e.g. PropellerAds, Adsterra, RichAds, Taboola) with the Who Sent You? **tracking link** as the destination URL,
   the same country/device targeting, and a daily budget that covers the range.
4. Each click hits `/go/<slug>`. Who Sent You? rejects automated agents, prefetches, wrong
   country/device and repeat clicks within 24 hours (logged, never charged), enforces
   today's target, deducts credits, and redirects to the page with `utm_source=whosentyou&utm_medium=paid`.
5. When a customer runs out of credits the campaign switches to *Out of credits*; pause the
   ad-network campaign too. Clicks that arrive while a campaign isn't running are forwarded
   but not counted.

Country checks use the `CF-IPCountry` header (Cloudflare) or `X-Vercel-IP-Country`. Run behind
one of those, or the ad network's own geo-targeting is the only country filter.

Ad-network APIs differ and need your own accounts, so step 3 is manual. To automate it, call the
network's API when a campaign is approved, paused or runs out of credits (see `server.js` admin routes).

## Billing

- No `STRIPE_SECRET_KEY` (development): choosing a plan adds its credits at once, marked as a test payment.
- With Stripe: plans use Stripe Checkout subscriptions. Point a webhook at `/stripe/webhook` for
  `checkout.session.completed`, `invoice.paid` and `customer.subscription.deleted`, and set `STRIPE_WEBHOOK_SECRET`.
  Each paid invoice adds that month's credits. Credits never expire.

## Plans

| Plan | Price | Credits | Campaigns | Max visits/day | Geos | API |
|---|---|---|---|---|---|---|
| Launch | $0 | 2,500 once | 1 | 500 | Worldwide, emerging | – |
| Starter | $15/mo | 120,000/mo | 5 | 5,000 | + growth markets | – |
| Growth | $69/mo | 650,000/mo | 25 | 25,000 | All, incl. premium | ✓ |
| Agency | $449/mo | 6,000,000/mo | Unlimited | 100,000 | All | ✓ |

Credits per visit: worldwide 2, emerging 3, growth 6, premium 10. Edit `src/plans.js` to change any of this,
and check your ad-network costs first so each plan stays profitable.
