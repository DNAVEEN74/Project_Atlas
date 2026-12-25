This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Product analytics

Analytics are disabled by default. To enable them, add a site in Plausible and set
`NEXT_PUBLIC_PLAUSIBLE_DOMAIN` to its domain (for example, `prepleague.in`) before
building the app. Set `NEXT_PUBLIC_PLAUSIBLE_ENDPOINT` to an HTTPS Events API URL
for a custom Plausible deployment. It defaults to `https://plausible.io/api/event`.
Create custom event goals for `Account Created`, `Practice Answer Submitted`,
`Sprint Started`, and `Sprint Completed` to use them in Plausible.
[Plausible Events API](https://plausible.io/docs/events-api)

PrepLeague contacts Plausible after a visitor opts in. The first-party
`pl_analytics_consent` cookie remembers the choice for 180 days, and visitors
can change it under Cookies & Analytics on the Privacy Policy page.
Requests use only approved page paths and allowlisted event names. They omit
query strings, fragments, question and session identifiers, account details,
referrers, and request credentials.

Run `node --test tests/product-analytics.test.cjs` to verify the consent gate
and payload with a mocked fetch.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
