// Normalized weather data read from the primary source (ob-havo-uz.com).
// Every field is nullable: the app never fills in values the source does not publish.

export type IconKey =
  | "sun"
  | "moon"
  | "cloud-sun"
  | "cloud-moon"
  | "cloud"
  | "clouds"
  | "rain"
  | "drizzle"
  | "snow"
  | "storm"
  | "fog"
  | "wind"
  | "unknown";

export interface HourlyPoint {
  time: string; // "17:00"
  datetime: string | null; // "2026-11-17T17:00"
  temperature: number | null;
  wind_speed: number | null;
  icon: IconKey;
}

export interface DailyPoint {
  date: string | null; // ISO date
  label: string | null; // "Seshanba, 17 noyabr"
  condition: string | null;
  icon: IconKey;
  temperature_max: number | null;
  temperature_min: number | null;
  humidity: number | null;
  precipitation_probability: number | null;
  wind_speed: number | null;
  pressure_mm: number | null;
}

export interface WeatherSnapshot {
  location_id: number;
  location_name: string;
  source_url: string;
  source_local_date: string | null;
  fetched_at: string;
  is_stale: boolean;
  current: {
    temperature: number | null;
    feels_like: number | null;
    condition: string | null;
    icon: IconKey;
    humidity: number | null;
    pressure_mm: number | null;
    wind_speed: number | null;
    wind_direction: string | null;
    cloud_cover: number | null;
    precipitation_probability: number | null;
    precipitation_note: string | null;
    precipitation_amount: number | null;
    temperature_min: number | null;
    temperature_max: number | null;
    day_range: { min: number | null; max: number | null };
    night_range: { min: number | null; max: number | null };
  };
  astro: {
    sunrise: string | null;
    sunset: string | null;
    day_length_minutes: number | null;
    moonrise: string | null;
    moonset: string | null;
    moon_phase: string | null;
  };
  air_quality: { aqi: number | null; label: string | null; level: string | null } | null;
  uv_index: number | null;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
}

export type WeatherResult =
  | { status: "ok" | "stale"; weather: WeatherSnapshot }
  | { status: "unavailable" | "source_error" | "not_found"; weather: null; message: string };

export const MAX_FORECAST_DAYS = 14;
