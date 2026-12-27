# Weatheroni

A full-stack weather dashboard combining the original Weatheroni experience with the real-time weather details from Real-Time-Weather-App — rebuilt as a Cloudflare Worker with a responsive frontend and server-side weather API.

## Features

- Live conditions by city, including temperature, feels-like temperature, humidity, wind, pressure, cloud cover and precipitation.
- 24-hour hourly outlook and seven-day forecast.
- Browser geolocation (permission-based) and quick city suggestions.
- Celsius/Fahrenheit toggle.
- Server-side API routes, input validation, friendly errors and edge caching.
- No weather API key required: powered by the free Open-Meteo geocoding and forecast APIs.
- Responsive, accessible UI with reduced-motion support.

## Architecture

- `src/index.js` — Cloudflare Worker API and static-asset router.
- `public/` — frontend assets served by the Worker.
- `wrangler.jsonc` — Cloudflare Workers + Static Assets configuration.

The legacy Express/RapidAPI and Django/OpenWeather implementations have been consolidated into one edge-deployed full-stack application. The original repositories remain intact; this repository is the unified deployment target.

## Local development

Requirements: Node.js 20+ and a Cloudflare account for deployment.

```bash
npm install
npm run dev
```

Wrangler starts a local development server. Open the URL printed in the terminal.

## Deploy to Cloudflare

1. Push this repository to GitHub (already connected if you use the GitHub repository directly).
2. In Cloudflare, open **Workers & Pages → Create → Import a repository** and select `harshit2k9/weatheroni`.
3. Use the repository root as the project directory.
4. Set the deploy command to `npx wrangler deploy`. No build command is required.
5. Deploy. The `wrangler.jsonc` file configures the Worker entry point and static assets.
   
You can also deploy from a terminal:

```bash
npx wrangler login
npm install
npm run deploy
```

No environment secrets are required for the weather provider. The Worker calls Open-Meteo server-side and caches forecast responses at the edge.

## API

```http
GET /api/health
GET /api/weather?city=New%20Delhi
```

The weather endpoint returns a normalized JSON response containing location metadata, current conditions, hourly data and daily forecast. Invalid city input returns HTTP 400; unknown cities return HTTP 404; upstream errors return HTTP 502.

## Data and attribution

Weather data and geocoding are provided by [Open-Meteo](https://open-meteo.com/). Review its current terms and attribution requirements before operating a high-traffic public deployment.

## License

No license is currently declared.
