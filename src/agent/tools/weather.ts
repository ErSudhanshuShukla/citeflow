import { traceable } from "langsmith/traceable";
import { describeWeatherCode } from "@/agent/helpers/web";
import type { AgentTool, ToolContext, ToolResult } from "@/agent/tools/types";

/**
 * Weather Tool — fetches live current weather for any city or region via Open-Meteo.
 */
export const weatherTool: AgentTool = {
  name: "weather",
  label: "Checking weather",
  description:
    "Fetches live current temperature, humidity, wind speed, and conditions for any city or region. Call for English/Hinglish weather questions (e.g. 'weather in Lucknow', 'mausam kaisa hai', 'temp in Delhi') AND follow-ups specifying another city (e.g. 'now for Ludhiana').",
  parameters: {
    type: "OBJECT",
    properties: {
      location: {
        type: "STRING",
        description: "City or region name, e.g. 'Lucknow', 'Mumbai', 'Tokyo'. Defaults to 'New Delhi' if unspecified.",
      },
    },
  },
  execute: traceable(
    async (ctx: ToolContext): Promise<ToolResult | null> => {
      const locationQuery =
        typeof ctx.args?.location === "string" && ctx.args.location.trim()
          ? ctx.args.location.trim()
          : "New Delhi";

      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(locationQuery)}&count=1&language=en&format=json`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!geoRes.ok) return null;

      const geoData = (await geoRes.json()) as {
        results?: Array<{
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      const place = geoData.results?.[0];
      if (!place) return null;

      const weatherRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!weatherRes.ok) return null;

      const weatherData = (await weatherRes.json()) as {
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          weather_code?: number;
        };
      };
      const cur = weatherData.current;
      if (!cur || typeof cur.temperature_2m !== "number") return null;

      const condition = describeWeatherCode(cur.weather_code ?? -1);
      const region = [place.name, place.admin1, place.country]
        .filter(Boolean)
        .join(", ");

      return {
        name: "weather",
        label: "Checked weather",
        detail: `${place.name} · ${cur.temperature_2m}°C, ${condition}`,
        contextBlock: `Live weather for ${region}:
- Temperature: ${cur.temperature_2m}°C (feels like ${cur.apparent_temperature ?? cur.temperature_2m}°C)
- Conditions: ${condition}
- Humidity: ${cur.relative_humidity_2m ?? "N/A"}%
- Wind speed: ${cur.wind_speed_10m ?? "N/A"} km/h`,
      };
    },
    { name: "tool:weather", run_type: "tool" }
  ),
};
