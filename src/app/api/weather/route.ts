import { NextResponse } from "next/server";
import {
  RT05_LOCATION,
  defaultAtmosphereByWib,
  describeWeatherCode,
  evaluateRainCondition,
  isWibDaytime,
  type Atmosphere,
  type LiveWeatherInfo,
} from "@/lib/atmosphere-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
const WEATHER_FETCH_TIMEOUT_MS = 5_000;

interface OpenMeteoCurrentResponse {
  current?: {
    temperature_2m?: number;
    is_day?: number;
    precipitation?: number;
    rain?: number;
    showers?: number;
    weather_code?: number;
    precipitation_probability?: number;
    wind_speed_10m?: number;
  };
}

let cachedWeather: { payload: LiveWeatherInfo; expiresAt: number } | null = null;

export async function GET() {
  const now = Date.now();
  const { lat, lon, city, address } = RT05_LOCATION;
  const fallbackDay = isWibDaytime(now);
  const timeAtmosphere = defaultAtmosphereByWib(now);

  if (cachedWeather && cachedWeather.expiresAt > now) {
    const freshAtmosphere: Atmosphere = cachedWeather.payload.isRaining ? "rain" : timeAtmosphere;
    return NextResponse.json(
      { ...cachedWeather.payload, atmosphere: freshAtmosphere },
      {
        headers: {
          "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
        },
      },
    );
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,is_day,precipitation,rain,showers,weather_code,precipitation_probability,wind_speed_10m&timezone=Asia%2FJakarta`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(WEATHER_FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = (await res.json()) as OpenMeteoCurrentResponse;
    const cur = data.current ?? {};
    const weatherCode = typeof cur.weather_code === "number" ? cur.weather_code : 0;
    const windSpeedKmh = typeof cur.wind_speed_10m === "number" ? Math.round(cur.wind_speed_10m) : 0;
    const isDay = typeof cur.is_day === "number" ? cur.is_day === 1 : fallbackDay;
    const precipitationMm = Math.max(
      typeof cur.precipitation === "number" ? cur.precipitation : 0,
      typeof cur.rain === "number" ? cur.rain : 0,
      typeof cur.showers === "number" ? cur.showers : 0,
    );
    const precipitationProbability =
      typeof cur.precipitation_probability === "number" ? cur.precipitation_probability : null;

    const isRaining = evaluateRainCondition({
      precipitationMm,
      weatherCode,
      precipitationProbability,
    });

    const atmosphere: Atmosphere = isRaining ? "rain" : timeAtmosphere;

    const payload: LiveWeatherInfo = {
      atmosphere,
      isRaining,
      isDay,
      temperatureC: typeof cur.temperature_2m === "number" ? Math.round(cur.temperature_2m) : null,
      weatherCode,
      conditionLabel: describeWeatherCode(weatherCode, isDay),
      city,
      address,
      updatedAt: new Date(now).toISOString(),
      precipitationMm,
      precipitationProbability,
      windSpeedKmh,
    };

    cachedWeather = {
      payload,
      expiresAt: now + WEATHER_CACHE_TTL_MS,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200",
      },
    });
  } catch {
    if (cachedWeather) {
      const staleAtmosphere: Atmosphere = cachedWeather.payload.isRaining ? "rain" : timeAtmosphere;
      return NextResponse.json(
        { ...cachedWeather.payload, atmosphere: staleAtmosphere },
        {
          headers: {
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800",
          },
        },
      );
    }

    const fallbackPayload: LiveWeatherInfo = {
      atmosphere: timeAtmosphere,
      isRaining: false,
      isDay: fallbackDay,
      temperatureC: null,
      weatherCode: 0,
      conditionLabel: fallbackDay ? "Siang Cerah" : "Malam Tenang",
      city,
      address,
      updatedAt: new Date(now).toISOString(),
      precipitationMm: 0,
      precipitationProbability: null,
      windSpeedKmh: 0,
    };

    return NextResponse.json(fallbackPayload, {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    });
  }
}
