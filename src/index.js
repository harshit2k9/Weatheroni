const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
});

const weatherCode = (code) => {
  if (code === 0) return "Clear sky";
  if ([1, 2].includes(code)) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Weather conditions";
};

async function getWeather({ city, latitude, longitude }) {
  let place;
  if (latitude !== null && longitude !== null) {
    place = { name: "Your location", admin1: "", country: "", country_code: "", latitude, longitude };
  } else {
    const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geoUrl.searchParams.set("name", city);
    geoUrl.searchParams.set("count", "1");
    geoUrl.searchParams.set("language", "en");
    geoUrl.searchParams.set("format", "json");
    const geoResponse = await fetch(geoUrl, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!geoResponse.ok) throw new Error("Location search is temporarily unavailable.");
    const geo = await geoResponse.json();
    place = geo.results?.[0];
    if (!place) return null;
  }

  const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
  forecastUrl.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "7",
    forecast_hours: "24"
  });
  const response = await fetch(forecastUrl, { cf: { cacheTtl: 600, cacheEverything: true } });
  if (!response.ok) throw new Error("Weather provider is temporarily unavailable.");
  const data = await response.json();
  return {
    location: {
      name: place.name,
      admin1: place.admin1 || "",
      country: place.country || "",
      country_code: place.country_code || "",
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: data.timezone
    },
    current: { ...data.current, description: weatherCode(data.current.weather_code) },
    hourly: data.hourly,
    daily: data.daily,
    units: { temperature: "°C", wind: "km/h", pressure: "hPa" },
    source: "Open-Meteo"
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") return json({ status: "ok", service: "Weatheroni API" });
    if (url.pathname === "/api/weather") {
      if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, { allow: "GET" });
      const city = (url.searchParams.get("city") || "").trim();
      const latRaw = url.searchParams.get("latitude");
      const lonRaw = url.searchParams.get("longitude");
      const hasCoordinates = latRaw !== null && lonRaw !== null;
      const latitude = hasCoordinates ? Number(latRaw) : null;
      const longitude = hasCoordinates ? Number(lonRaw) : null;
      const validCity = city.length > 0 && city.length <= 80 && /^[\p{L}\p{M}\d .,'-]+$/u.test(city);
      const validCoordinates = hasCoordinates && Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
      if (!validCity && !validCoordinates) return json({ error: "Enter a valid city name or location." }, 400);

      const cache = caches.default;
      const key = validCoordinates ? `coords:${latitude.toFixed(2)},${longitude.toFixed(2)}` : `city:${city.toLowerCase()}`;
      const cacheKey = new Request(new URL("/api/weather?key=" + encodeURIComponent(key), url.origin), request);
      const cached = await cache.match(cacheKey);
      if (cached) return new Response(cached.body, cached);
      try {
        const result = await getWeather({ city, latitude: validCoordinates ? latitude : null, longitude: validCoordinates ? longitude : null });
        if (!result) return json({ error: "We couldn't find that city. Check the spelling and try again." }, 404);
        const response = json(result, 200, { "cache-control": "public, max-age=300, s-maxage=600" });
        await cache.put(cacheKey, response.clone());
        return response;
      } catch (error) {
        return json({ error: error.message || "Weather service is temporarily unavailable." }, 502);
      }
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "API endpoint not found." }, 404);
    return env.ASSETS.fetch(request);
  }
};
