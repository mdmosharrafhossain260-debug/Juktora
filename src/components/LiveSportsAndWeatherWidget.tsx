import React, { useState, useEffect, useCallback } from 'react';
import {
  Trophy,
  CloudSun,
  Sun,
  Moon,
  Cloud,
  CloudRain,
  CloudLightning,
  Snowflake,
  MapPin,
  Wind,
  Droplets,
  RefreshCw,
  ExternalLink,
  Navigation,
  X,
  Clock,
  Activity,
} from 'lucide-react';
import { db } from '../services/db';

interface LiveSportMatch {
  id: string;
  sport: 'cricket' | 'football' | 'basketball';
  league: string;
  state: 'in' | 'pre' | 'post';
  statusText: string;
  startTimeIso: string;
  homeTeam: {
    name: string;
    shortName: string;
    logo: string;
    score: string;
  };
  awayTeam: {
    name: string;
    shortName: string;
    logo: string;
    score: string;
  };
  note?: string;
  liveUrl: string;
  sourceSite: string;
}

interface LiveWeatherState {
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  weatherCode: number;
  isDay: boolean;
  placeName: string;
  updatedAt: number;
}

const WEATHER_GEO_CACHE_KEY = 'juktora_live_weather_coords_v1';
const SPORTS_CACHE_KEY = 'juktora_live_sports_cache_v1';

async function fetchDirectEspnFallback(): Promise<LiveSportMatch[]> {
  const feeds: Array<{
    url: string;
    sport: 'cricket' | 'football' | 'basketball';
    league: string;
    source: string;
    defaultUrl: string;
  }> = [
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/cricket/8032/scoreboard',
      sport: 'cricket',
      league: 'International Cricket',
      source: 'ESPNcricinfo',
      defaultUrl: 'https://www.espncricinfo.com/live-cricket-score',
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/cricket/8048/scoreboard',
      sport: 'cricket',
      league: 'IPL / T20',
      source: 'ESPNcricinfo',
      defaultUrl: 'https://www.espncricinfo.com/live-cricket-score',
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard',
      sport: 'football',
      league: 'Premier League',
      source: 'ESPN',
      defaultUrl: 'https://www.espn.com/soccer/scoreboard/_/league/eng.1',
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard',
      sport: 'football',
      league: 'LaLiga',
      source: 'ESPN',
      defaultUrl: 'https://www.espn.com/soccer/scoreboard/_/league/esp.1',
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard',
      sport: 'football',
      league: 'UEFA Champions League',
      source: 'ESPN',
      defaultUrl: 'https://www.espn.com/soccer/scoreboard/_/league/uefa.champions',
    },
    {
      url: 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard',
      sport: 'basketball',
      league: 'NBA',
      source: 'ESPN',
      defaultUrl: 'https://www.espn.com/nba/scoreboard',
    },
  ];

  const results = await Promise.all(
    feeds.map(async (f) => {
      try {
        const resp = await fetch(f.url, { headers: { Accept: 'application/json' } });
        if (!resp.ok) return [] as LiveSportMatch[];
        const data = await resp.json();
        const leagueTitle = String(
          data?.leagues?.[0]?.abbreviation || data?.leagues?.[0]?.shortName || f.league
        ).slice(0, 28);
        const events: any[] = Array.isArray(data?.events) ? data.events : [];
        const items: LiveSportMatch[] = [];
        for (const ev of events.slice(0, 10)) {
          const comp = ev?.competitions?.[0];
          const competitors: any[] = Array.isArray(comp?.competitors) ? comp.competitors : [];
          if (competitors.length < 2) continue;
          const home = competitors.find((c) => c?.homeAway === 'home') || competitors[0];
          const away = competitors.find((c) => c?.homeAway === 'away') || competitors[1];
          const rawState = String(ev?.status?.type?.state || comp?.status?.type?.state || 'pre');
          const state: 'in' | 'pre' | 'post' =
            rawState === 'in' ? 'in' : rawState === 'post' ? 'post' : 'pre';
          const statusText = String(
            ev?.status?.type?.shortDetail ||
              comp?.status?.type?.shortDetail ||
              ev?.status?.type?.detail ||
              (state === 'in' ? 'LIVE' : state === 'post' ? 'Final' : 'Scheduled')
          ).trim();

          const readScore = (c: any) => {
            if (state === 'pre') return '—';
            if (typeof c?.score === 'string' && c.score.trim()) return c.score.trim();
            if (c?.score && typeof c.score === 'object' && c.score.value !== undefined) {
              return String(c.score.displayValue ?? c.score.value);
            }
            if (Array.isArray(c?.linescores) && c.linescores.length > 0) {
              const ls = c.linescores[c.linescores.length - 1];
              if (ls?.runs !== undefined) {
                const wk = ls.wickets !== undefined ? `/${ls.wickets}` : '';
                const ov = ls.overs ? ` (${ls.overs})` : '';
                return `${ls.runs}${wk}${ov}`;
              }
            }
            return '0';
          };

          const rawLink = Array.isArray(ev?.links)
            ? ev.links.find((l: any) => typeof l?.href === 'string' && l.href.startsWith('http'))?.href
            : '';

          items.push({
            id: `${f.sport}_${String(ev?.id || items.length)}`,
            sport: f.sport,
            league: leagueTitle,
            state,
            statusText,
            startTimeIso: String(ev?.date || new Date().toISOString()),
            homeTeam: {
              name: String(home?.team?.displayName || home?.team?.name || 'Home'),
              shortName: String(
                home?.team?.abbreviation || home?.team?.shortDisplayName || home?.team?.name || 'HOME'
              ).slice(0, 14),
              logo: String(home?.team?.logo || home?.team?.logos?.[0]?.href || '').replace(
                /^http:\/\//i,
                'https://'
              ),
              score: readScore(home),
            },
            awayTeam: {
              name: String(away?.team?.displayName || away?.team?.name || 'Away'),
              shortName: String(
                away?.team?.abbreviation || away?.team?.shortDisplayName || away?.team?.name || 'AWAY'
              ).slice(0, 14),
              logo: String(away?.team?.logo || away?.team?.logos?.[0]?.href || '').replace(
                /^http:\/\//i,
                'https://'
              ),
              score: readScore(away),
            },
            note: String(comp?.notes?.[0]?.headline || ev?.status?.type?.description || '').trim() || undefined,
            liveUrl: (rawLink || f.defaultUrl).replace(/^http:\/\//i, 'https://'),
            sourceSite: f.source,
          });
        }
        return items;
      } catch {
        return [] as LiveSportMatch[];
      }
    })
  );

  const dedup = new Map<string, LiveSportMatch>();
  for (const list of results) {
    for (const item of list) {
      const key = `${item.sport}:${item.homeTeam.name.toLowerCase()}_vs_${item.awayTeam.name.toLowerCase()}`;
      if (!dedup.has(key)) dedup.set(key, item);
    }
  }
  const prio: Record<'in' | 'pre' | 'post', number> = { in: 0, pre: 1, post: 2 };
  return Array.from(dedup.values())
    .sort((a, b) => prio[a.state] - prio[b.state])
    .slice(0, 28);
}

function describeWmoWeatherCode(
  code: number,
  isDay: boolean,
  isBn: boolean
): { label: string; kind: 'sun' | 'moon' | 'partly' | 'cloud' | 'rain' | 'storm' | 'snow' } {
  if (code === 0) {
    return {
      label: isBn ? (isDay ? 'পরিষ্কার আকাশ' : 'পরিষ্কার রাত') : isDay ? 'Clear Sky' : 'Clear Night',
      kind: isDay ? 'sun' : 'moon',
    };
  }
  if (code === 1 || code === 2) {
    return {
      label: isBn ? 'আংশিক মেঘলা' : 'Partly Cloudy',
      kind: 'partly',
    };
  }
  if (code === 3 || code === 45 || code === 48) {
    return {
      label: isBn ? 'মেঘলা আকাশ' : 'Cloudy / Mist',
      kind: 'cloud',
    };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      label: isBn ? 'বৃষ্টিপাত' : 'Rain Showers',
      kind: 'rain',
    };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return {
      label: isBn ? 'তুষারপাত' : 'Snow',
      kind: 'snow',
    };
  }
  if (code >= 95) {
    return {
      label: isBn ? 'বজ্রসহ ঝড়বৃষ্টি' : 'Thunderstorm',
      kind: 'storm',
    };
  }
  return {
    label: isBn ? 'মনোরম আবহাওয়া' : 'Fair Weather',
    kind: 'partly',
  };
}

const WeatherConditionIcon: React.FC<{
  kind: 'sun' | 'moon' | 'partly' | 'cloud' | 'rain' | 'storm' | 'snow';
  className?: string;
}> = ({ kind, className = 'w-7 h-7' }) => {
  switch (kind) {
    case 'sun':
      return <Sun className={`${className} text-amber-400`} />;
    case 'moon':
      return <Moon className={`${className} text-indigo-300`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-amber-400`} />;
    case 'snow':
      return <Snowflake className={`${className} text-cyan-300`} />;
    case 'cloud':
      return <Cloud className={`${className} text-slate-300`} />;
    default:
      return <CloudSun className={`${className} text-amber-300`} />;
  }
};

export const LiveSportsAndWeatherWidget: React.FC = () => {
  const isBn = db.getLanguage() === 'bn';

  const [sportFilter, setSportFilter] = useState<'all' | 'cricket' | 'football' | 'basketball'>(
    'all'
  );
  const [matches, setMatches] = useState<LiveSportMatch[]>(() => {
    try {
      const raw = localStorage.getItem(SPORTS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.matches)) return parsed.matches;
      }
    } catch {}
    return [];
  });
  const [loadingSports, setLoadingSports] = useState(() => matches.length === 0);
  const [refreshingSports, setRefreshingSports] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<LiveSportMatch | null>(null);

  const [weather, setWeather] = useState<LiveWeatherState | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    'prompt' | 'requesting' | 'granted' | 'denied' | 'unsupported'
  >('prompt');
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const persistSportsCache = (list: LiveSportMatch[]) => {
    try {
      localStorage.setItem(SPORTS_CACHE_KEY, JSON.stringify({ matches: list, ts: Date.now() }));
    } catch {}
  };

  const fetchSportsScores = useCallback(async (force = false) => {
    if (force) setRefreshingSports(true);
    let loaded: LiveSportMatch[] = [];
    try {
      const res = await fetch(`/api/live/sports${force ? '?force=1' : ''}`, {
        headers: { Accept: 'application/json' },
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data?.matches) && data.matches.length > 0) {
          loaded = data.matches;
        }
      }
    } catch {
      // Fall through to CORS ESPN direct fetch
    }

    if (loaded.length === 0) {
      loaded = await fetchDirectEspnFallback();
    }

    if (loaded.length > 0) {
      setMatches(loaded);
      persistSportsCache(loaded);
    }

    setLoadingSports(false);
    setRefreshingSports(false);
  }, []);

  useEffect(() => {
    void fetchSportsScores(false);
    const id = window.setInterval(() => {
      void fetchSportsScores(false);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [fetchSportsScores]);

  const loadWeatherForCoords = useCallback(async (lat: number, lng: number) => {
    try {
      const [meteoRes, geoRes] = await Promise.all([
        fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
            String(lat)
          )}&longitude=${encodeURIComponent(
            String(lng)
          )}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&timezone=auto`
        ),
        fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
            String(lat)
          )}&longitude=${encodeURIComponent(String(lng))}&localityLanguage=en`
        ).catch(() => null),
      ]);

      if (!meteoRes.ok) {
        setWeatherError('Could not load weather right now.');
        return;
      }
      const meteoData = await meteoRes.json();
      const cur = meteoData?.current;
      if (!cur) return;

      let placeName = '';
      if (geoRes && geoRes.ok) {
        try {
          const geoJson = await geoRes.json();
          const city = String(
            geoJson?.city || geoJson?.locality || geoJson?.principalSubdivision || ''
          ).trim();
          const country = String(geoJson?.countryCode || geoJson?.countryName || '').trim();
          placeName = [city, country].filter(Boolean).join(', ');
        } catch {}
      }
      if (!placeName) {
        placeName = `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
      }

      setWeather({
        tempC: Math.round(Number(cur.temperature_2m) || 0),
        feelsLikeC: Math.round(Number(cur.apparent_temperature) || 0),
        humidity: Math.round(Number(cur.relative_humidity_2m) || 0),
        windKmh: Math.round(Number(cur.wind_speed_10m) || 0),
        weatherCode: Number(cur.weather_code) || 0,
        isDay: Number(cur.is_day) === 1,
        placeName,
        updatedAt: Date.now(),
      });
      setWeatherError(null);
      setLocationStatus('granted');

      try {
        localStorage.setItem(WEATHER_GEO_CACHE_KEY, JSON.stringify({ lat, lng, ts: Date.now() }));
      } catch {}
    } catch {
      setWeatherError('Weather service temporarily unreachable.');
    }
  }, []);

  const requestUserLocationWeather = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unsupported');
      return;
    }
    setLocationStatus('requesting');
    setWeatherError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void loadWeatherForCoords(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setLocationStatus('denied');
        } else {
          setLocationStatus('prompt');
          setWeatherError(
            isBn ? 'লোকেশন সিগন্যাল পাওয়া যায়নি, আবার চেষ্টা করুন।' : 'Location timed out. Tap to retry.'
          );
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 12_000,
        maximumAge: 5 * 60 * 1000,
      }
    );
  }, [isBn, loadWeatherForCoords]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationStatus('unsupported');
      return;
    }

    try {
      const cachedRaw = localStorage.getItem(WEATHER_GEO_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
          void loadWeatherForCoords(parsed.lat, parsed.lng);
        }
      }
    } catch {}

    requestUserLocationWeather();
  }, [loadWeatherForCoords, requestUserLocationWeather]);

  useEffect(() => {
    if (locationStatus !== 'granted') return;
    const id = window.setInterval(() => {
      requestUserLocationWeather();
    }, 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [locationStatus, requestUserLocationWeather]);

  const filteredMatches =
    sportFilter === 'all' ? matches : matches.filter((m) => m.sport === sportFilter);
  const liveCount = matches.filter((m) => m.state === 'in').length;
  const weatherDesc = weather
    ? describeWmoWeatherCode(weather.weatherCode, weather.isDay, isBn)
    : null;

  return (
    <div className="bg-white dark:bg-[#242526] rounded-xl shadow-xs border border-gray-200 dark:border-[#3E4042]/80 p-3 sm:p-3.5 mb-3 space-y-3">
      {/* Top Row: Live Local Weather Card */}
      <div className="rounded-xl bg-gradient-to-r from-[#1877F2]/12 via-sky-500/10 to-indigo-500/10 dark:from-[#1877F2]/20 dark:via-[#1C2A3B] dark:to-[#1E2430] border border-[#1877F2]/25 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {weather && weatherDesc ? (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white/80 dark:bg-[#242526]/90 border border-black/5 dark:border-white/10 flex items-center justify-center shrink-0 shadow-xs">
                <WeatherConditionIcon kind={weatherDesc.kind} className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[20px] font-extrabold text-[#050505] dark:text-white leading-none tabular-nums">
                    {weather.tempC}°C
                  </span>
                  <span className="text-[12px] font-semibold text-[#1877F2] dark:text-sky-300">
                    {weatherDesc.label}
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    LIVE
                  </span>
                </div>
                <p className="text-[12px] text-[#65676B] dark:text-[#B0B3B8] flex items-center gap-1 mt-0.5 truncate">
                  <MapPin className="w-3 h-3 text-[#1877F2] shrink-0" />
                  <span className="truncate font-medium">{weather.placeName}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[#65676B] dark:text-[#B0B3B8] ml-auto">
              <span className="inline-flex items-center gap-1">
                <Droplets className="w-3.5 h-3.5 text-sky-400" />
                <strong className="text-[#050505] dark:text-white">{weather.humidity}%</strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <Wind className="w-3.5 h-3.5 text-teal-400" />
                <strong className="text-[#050505] dark:text-white">{weather.windKmh} km/h</strong>
              </span>
              <button
                type="button"
                onClick={requestUserLocationWeather}
                className="p-1.5 rounded-lg bg-white/70 dark:bg-white/10 hover:bg-white dark:hover:bg-white/15 text-[#050505] dark:text-white transition-colors cursor-pointer"
                title={isBn ? 'লাইভ আবহাওয়া রিফ্রেশ করুন' : 'Refresh Live Weather'}
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        ) : (
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center shrink-0">
                <CloudSun className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                  {isBn ? 'লাইভ আবহাওয়া (Live Weather)' : 'Live Local Weather'}
                </p>
                <p className="text-[11px] text-[#65676B] dark:text-[#B0B3B8] truncate">
                  {locationStatus === 'requesting'
                    ? isBn
                      ? 'আপনার লোকেশন থেকে লাইভ আবহাওয়া লোড হচ্ছে...'
                      : 'Detecting your location for live weather...'
                    : locationStatus === 'denied'
                    ? isBn
                      ? 'ব্রাউজারের Location Permission অন করে লাইভ আবহাওয়া দেখুন'
                      : 'Allow browser Location permission to see live weather'
                    : weatherError ||
                      (isBn
                        ? 'আপনার এলাকার লাইভ তাপমাত্রা দেখতে লোকেশন অনুমতি দিন'
                        : 'Allow location permission for real-time local weather')}
                </p>
              </div>
            </div>

            {locationStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={requestUserLocationWeather}
                disabled={locationStatus === 'requesting'}
                className="px-3 py-1.5 rounded-lg bg-[#1877F2] hover:bg-[#166FE5] disabled:opacity-60 text-white text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{isBn ? 'লোকেশন অন করুন' : 'Allow Location'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Section: Live Sports Results */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
              <Trophy className="w-3.5 h-3.5" />
            </div>
            <h3 className="text-[15px] font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
              {isBn ? 'লাইভ খেলার ফলাফল (Live Sports)' : 'Live Sports Results'}
            </h3>
            {liveCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-500 text-[10px] font-extrabold">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                {liveCount} LIVE
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: isBn ? 'সব' : 'All' },
                { id: 'cricket', label: isBn ? 'ক্রিকেট' : 'Cricket' },
                { id: 'football', label: isBn ? 'ফুটবল' : 'Football' },
                { id: 'basketball', label: 'NBA' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSportFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                  sportFilter === tab.id
                    ? 'bg-[#1877F2] text-white'
                    : 'bg-gray-100 dark:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => void fetchSportsScores(true)}
              className="p-1.5 rounded-lg bg-gray-100 dark:bg-[#3A3B3C] text-[#65676B] dark:text-[#B0B3B8] hover:text-[#050505] dark:hover:text-white transition-colors cursor-pointer shrink-0"
              title={isBn ? 'লাইভ স্কোর রিফ্রেশ করুন' : 'Refresh Live Scores'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingSports ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loadingSports ? (
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="w-[228px] h-[108px] shrink-0 rounded-xl bg-gray-100 dark:bg-[#1C1D1E] border border-gray-200 dark:border-[#3E4042]/70 animate-pulse p-3"
              />
            ))}
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="rounded-xl bg-gray-50 dark:bg-[#1C1D1E] border border-gray-200 dark:border-[#3E4042]/60 px-3.5 py-3 flex items-center justify-between gap-2 text-xs text-[#65676B] dark:text-[#B0B3B8]">
            <span>
              {isBn
                ? 'এই ক্যাটাগরিতে বর্তমানে কোনো ম্যাচ নেই।'
                : 'No matches listed in this category right now.'}
            </span>
            <button
              type="button"
              onClick={() => void fetchSportsScores(true)}
              className="inline-flex items-center gap-1 text-[#1877F2] font-semibold hover:underline shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{isBn ? 'আবার দেখুন' : 'Retry'}</span>
            </button>
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {filteredMatches.map((m) => {
              const isLive = m.state === 'in';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMatch(m)}
                  className="w-[236px] shrink-0 rounded-xl border border-gray-200 dark:border-[#3E4042]/80 bg-gray-50/80 dark:bg-[#1C1D1E] hover:border-[#1877F2]/60 p-2.5 flex flex-col justify-between transition-all group text-left cursor-pointer"
                  title={`${m.homeTeam.name} vs ${m.awayTeam.name} — ${m.sourceSite}`}
                >
                  {/* Top League + Live Status */}
                  <div className="flex items-center justify-between gap-1.5 mb-2 w-full">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#65676B] dark:text-[#B0B3B8] truncate">
                      {m.sport === 'cricket' ? '🏏' : m.sport === 'football' ? '⚽' : '🏀'}{' '}
                      {m.league}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold shrink-0 flex items-center gap-1 ${
                        isLive
                          ? 'bg-rose-500/15 text-rose-500'
                          : m.state === 'post'
                          ? 'bg-slate-500/15 text-[#65676B] dark:text-[#B0B3B8]'
                          : 'bg-[#1877F2]/15 text-[#1877F2]'
                      }`}
                    >
                      {isLive && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />}
                      <span className="truncate max-w-[92px]">{m.statusText}</span>
                    </span>
                  </div>

                  {/* Two Teams & Live Scores */}
                  <div className="space-y-1.5 w-full">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {m.homeTeam.logo ? (
                          <img
                            src={m.homeTeam.logo}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 object-contain shrink-0"
                          />
                        ) : (
                          <span className="w-4 h-4 rounded-full bg-[#1877F2]/20 text-[#1877F2] text-[9px] font-bold flex items-center justify-center shrink-0">
                            {m.homeTeam.shortName.slice(0, 2)}
                          </span>
                        )}
                        <span className="text-[12px] font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                          {m.homeTeam.shortName || m.homeTeam.name}
                        </span>
                      </div>
                      <span className="text-[12px] font-extrabold text-[#050505] dark:text-white tabular-nums shrink-0">
                        {m.homeTeam.score}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {m.awayTeam.logo ? (
                          <img
                            src={m.awayTeam.logo}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-4 h-4 object-contain shrink-0"
                          />
                        ) : (
                          <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 text-[9px] font-bold flex items-center justify-center shrink-0">
                            {m.awayTeam.shortName.slice(0, 2)}
                          </span>
                        )}
                        <span className="text-[12px] font-semibold text-[#050505] dark:text-[#E4E6EB] truncate">
                          {m.awayTeam.shortName || m.awayTeam.name}
                        </span>
                      </div>
                      <span className="text-[12px] font-extrabold text-[#050505] dark:text-white tabular-nums shrink-0">
                        {m.awayTeam.score}
                      </span>
                    </div>
                  </div>

                  {/* Footer Live Source Link */}
                  <div className="mt-2 pt-1.5 border-t border-gray-200/80 dark:border-[#3E4042]/60 flex items-center justify-between text-[10px] text-[#65676B] dark:text-[#B0B3B8] w-full">
                    <span className="truncate">{m.sourceSite} Live</span>
                    <span className="inline-flex items-center gap-0.5 text-[#1877F2] font-semibold group-hover:underline shrink-0">
                      <span>{isBn ? 'স্কোরকার্ড' : 'Scorecard'}</span>
                      <Activity className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive In-App Match Scorecard Details Drawer */}
      {selectedMatch && (
        <div
          onClick={() => setSelectedMatch(null)}
          className="fixed inset-0 z-70 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#242526] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-xs font-extrabold text-white uppercase tracking-wider truncate">
                  {selectedMatch.league}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                className="p-1.5 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 ${
                    selectedMatch.state === 'in'
                      ? 'bg-rose-500/20 text-rose-400'
                      : selectedMatch.state === 'post'
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-[#1877F2]/20 text-[#4599FF]'
                  }`}
                >
                  {selectedMatch.state === 'in' && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                  )}
                  <span>{selectedMatch.statusText}</span>
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {new Date(selectedMatch.startTimeIso).toLocaleString()}
                </span>
              </div>

              <div className="bg-[#18191a] border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {selectedMatch.homeTeam.logo ? (
                      <img
                        src={selectedMatch.homeTeam.logo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 object-contain shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#1877F2]/20 text-[#4599FF] font-black text-xs flex items-center justify-center shrink-0">
                        {selectedMatch.homeTeam.shortName.slice(0, 3)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white truncate">
                        {selectedMatch.homeTeam.name}
                      </p>
                      <p className="text-[11px] text-slate-400">{selectedMatch.homeTeam.shortName}</p>
                    </div>
                  </div>
                  <span className="text-xl font-black text-white tabular-nums shrink-0">
                    {selectedMatch.homeTeam.score}
                  </span>
                </div>

                <div className="h-px bg-slate-800" />

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {selectedMatch.awayTeam.logo ? (
                      <img
                        src={selectedMatch.awayTeam.logo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 object-contain shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 font-black text-xs flex items-center justify-center shrink-0">
                        {selectedMatch.awayTeam.shortName.slice(0, 3)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white truncate">
                        {selectedMatch.awayTeam.name}
                      </p>
                      <p className="text-[11px] text-slate-400">{selectedMatch.awayTeam.shortName}</p>
                    </div>
                  </div>
                  <span className="text-xl font-black text-white tabular-nums shrink-0">
                    {selectedMatch.awayTeam.score}
                  </span>
                </div>
              </div>

              {selectedMatch.note && (
                <p className="text-xs text-slate-300 bg-slate-800/70 rounded-xl px-3 py-2 border border-slate-700/70">
                  {selectedMatch.note}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void fetchSportsScores(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingSports ? 'animate-spin' : ''}`} />
                  <span>{isBn ? 'আপডেট' : 'Refresh'}</span>
                </button>
                <a
                  href={selectedMatch.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-[#1877F2] hover:bg-blue-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <span>{isBn ? `${selectedMatch.sourceSite}-এ সম্পূর্ণ স্কোর` : `Full Scorecard on ${selectedMatch.sourceSite}`}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
