// Accurate visual landmass centroids [lng, lat] for world countries
// Used to place Human Map dots accurately on each practitioner's country.

export interface CountryCoord {
  name: string;
  lat: number;
  lng: number;
}

const COUNTRIES_LIST: Array<{ name: string; lat: number; lng: number; aliases?: string[] }> = [
  // North America
  { name: 'United States', lat: 39.8, lng: -98.5, aliases: ['usa', 'us', 'u.s.', 'u.s.a.', 'u.s.a', 'united states of america', 'america', 'states'] },
  { name: 'Canada', lat: 56.1, lng: -106.3, aliases: ['ca', 'can'] },
  { name: 'Mexico', lat: 23.6, lng: -102.5, aliases: ['mx', 'mex', 'méxico'] },
  { name: 'Guatemala', lat: 15.7, lng: -90.2 },
  { name: 'Belize', lat: 17.2, lng: -88.5 },
  { name: 'Honduras', lat: 15.2, lng: -86.2 },
  { name: 'El Salvador', lat: 13.8, lng: -88.9 },
  { name: 'Nicaragua', lat: 12.9, lng: -85.2 },
  { name: 'Costa Rica', lat: 9.7, lng: -83.8 },
  { name: 'Panama', lat: 8.5, lng: -80.8, aliases: ['panamá'] },
  { name: 'Cuba', lat: 21.5, lng: -79.5 },
  { name: 'Jamaica', lat: 18.1, lng: -77.3 },
  { name: 'Haiti', lat: 18.9, lng: -72.3 },
  { name: 'Dominican Republic', lat: 18.7, lng: -70.2 },
  { name: 'Puerto Rico', lat: 18.2, lng: -66.5 },
  { name: 'Bahamas', lat: 25.0, lng: -77.4, aliases: ['the bahamas'] },
  { name: 'Trinidad and Tobago', lat: 10.6, lng: -61.3, aliases: ['trinidad', 'tobago'] },
  { name: 'Barbados', lat: 13.2, lng: -59.5 },
  { name: 'Greenland', lat: 71.7, lng: -42.6 },

  // South America
  { name: 'Brazil', lat: -14.2, lng: -51.9, aliases: ['brasil', 'br'] },
  { name: 'Argentina', lat: -38.4, lng: -63.6, aliases: ['ar'] },
  { name: 'Colombia', lat: 4.6, lng: -74.1, aliases: ['co'] },
  { name: 'Chile', lat: -35.7, lng: -71.5, aliases: ['cl'] },
  { name: 'Peru', lat: -9.2, lng: -75.0, aliases: ['perú', 'pe'] },
  { name: 'Venezuela', lat: 6.4, lng: -66.6 },
  { name: 'Ecuador', lat: -1.8, lng: -78.2 },
  { name: 'Bolivia', lat: -16.3, lng: -63.6 },
  { name: 'Paraguay', lat: -23.4, lng: -58.4 },
  { name: 'Uruguay', lat: -32.5, lng: -55.8 },
  { name: 'Guyana', lat: 4.9, lng: -58.9 },
  { name: 'Suriname', lat: 3.9, lng: -56.0 },

  // Europe
  { name: 'United Kingdom', lat: 54.3, lng: -2.5, aliases: ['uk', 'u.k.', 'u.k', 'great britain', 'britain', 'england', 'scotland', 'wales', 'northern ireland', 'gb'] },
  { name: 'Ireland', lat: 53.4, lng: -8.2, aliases: ['republic of ireland', 'eire'] },
  { name: 'France', lat: 46.6, lng: 2.2, aliases: ['fr'] },
  { name: 'Germany', lat: 51.2, lng: 10.4, aliases: ['deutschland', 'de'] },
  { name: 'Italy', lat: 42.5, lng: 12.6, aliases: ['italia', 'it'] },
  { name: 'Spain', lat: 40.4, lng: -3.7, aliases: ['españa', 'espana', 'es'] },
  { name: 'Portugal', lat: 39.4, lng: -8.2, aliases: ['pt'] },
  { name: 'Netherlands', lat: 52.1, lng: 5.3, aliases: ['the netherlands', 'holland', 'nl'] },
  { name: 'Belgium', lat: 50.5, lng: 4.5, aliases: ['belgique', 'belgië', 'be'] },
  { name: 'Switzerland', lat: 46.8, lng: 8.2, aliases: ['schweiz', 'suisse', 'ch'] },
  { name: 'Austria', lat: 47.5, lng: 14.5, aliases: ['österreich', 'osterreich', 'at'] },
  { name: 'Poland', lat: 51.9, lng: 19.1, aliases: ['polska', 'pl'] },
  { name: 'Czech Republic', lat: 49.8, lng: 15.5, aliases: ['czechia', 'cz'] },
  { name: 'Slovakia', lat: 48.7, lng: 19.7 },
  { name: 'Hungary', lat: 47.2, lng: 19.5 },
  { name: 'Romania', lat: 45.9, lng: 25.0 },
  { name: 'Bulgaria', lat: 42.7, lng: 25.5 },
  { name: 'Greece', lat: 39.1, lng: 21.8, aliases: ['hellas', 'gr'] },
  { name: 'Sweden', lat: 60.1, lng: 18.6, aliases: ['sverige', 'se'] },
  { name: 'Norway', lat: 60.5, lng: 8.5, aliases: ['norge', 'no'] },
  { name: 'Denmark', lat: 56.3, lng: 9.5, aliases: ['danmark', 'dk'] },
  { name: 'Finland', lat: 61.9, lng: 25.7, aliases: ['suomi', 'fi'] },
  { name: 'Iceland', lat: 65.0, lng: -19.0, aliases: ['ísland', 'is'] },
  { name: 'Ukraine', lat: 48.4, lng: 31.2, aliases: ['ua'] },
  { name: 'Belarus', lat: 53.7, lng: 27.9 },
  { name: 'Russia', lat: 61.5, lng: 95.0, aliases: ['russian federation', 'ru'] },
  { name: 'Estonia', lat: 58.6, lng: 25.0 },
  { name: 'Latvia', lat: 56.9, lng: 24.6 },
  { name: 'Lithuania', lat: 55.2, lng: 23.9 },
  { name: 'Croatia', lat: 45.1, lng: 15.2 },
  { name: 'Slovenia', lat: 46.2, lng: 14.9 },
  { name: 'Serbia', lat: 44.0, lng: 21.0 },
  { name: 'Bosnia and Herzegovina', lat: 43.9, lng: 17.7, aliases: ['bosnia'] },
  { name: 'Montenegro', lat: 42.7, lng: 19.4 },
  { name: 'Albania', lat: 41.2, lng: 20.2 },
  { name: 'North Macedonia', lat: 41.6, lng: 21.7, aliases: ['macedonia'] },
  { name: 'Moldova', lat: 47.4, lng: 28.4 },
  { name: 'Luxembourg', lat: 49.8, lng: 6.1 },
  { name: 'Malta', lat: 35.9, lng: 14.4 },
  { name: 'Cyprus', lat: 35.1, lng: 33.4 },
  { name: 'Georgia', lat: 42.3, lng: 43.4, aliases: ['sakartvelo'] },
  { name: 'Armenia', lat: 40.1, lng: 45.0 },
  { name: 'Azerbaijan', lat: 40.1, lng: 47.6 },
  { name: 'Turkey', lat: 39.0, lng: 35.2, aliases: ['türkiye', 'turkiye', 'tr'] },

  // Asia
  { name: 'India', lat: 22.5, lng: 79.0, aliases: ['bharat', 'in', 'ind'] },
  { name: 'Pakistan', lat: 30.4, lng: 69.3, aliases: ['pk'] },
  { name: 'Bangladesh', lat: 23.7, lng: 90.4, aliases: ['bd'] },
  { name: 'Sri Lanka', lat: 7.9, lng: 80.8, aliases: ['lk'] },
  { name: 'Nepal', lat: 28.4, lng: 84.1, aliases: ['np'] },
  { name: 'Bhutan', lat: 27.5, lng: 90.4 },
  { name: 'Maldives', lat: 3.2, lng: 73.2 },
  { name: 'Afghanistan', lat: 33.9, lng: 67.7 },
  { name: 'China', lat: 35.8, lng: 104.2, aliases: ['prc', 'cn', "people's republic of china"] },
  { name: 'Hong Kong', lat: 22.3, lng: 114.2, aliases: ['hk'] },
  { name: 'Taiwan', lat: 23.7, lng: 121.0, aliases: ['tw', 'roc'] },
  { name: 'Japan', lat: 36.2, lng: 138.3, aliases: ['nippon', 'jp'] },
  { name: 'South Korea', lat: 36.5, lng: 127.8, aliases: ['korea', 'republic of korea', 'kr', 'rok'] },
  { name: 'North Korea', lat: 40.3, lng: 127.5 },
  { name: 'Mongolia', lat: 46.9, lng: 103.8 },
  { name: 'Thailand', lat: 15.9, lng: 100.9, aliases: ['th'] },
  { name: 'Vietnam', lat: 14.1, lng: 108.3, aliases: ['viet nam', 'vn'] },
  { name: 'Cambodia', lat: 12.6, lng: 105.0 },
  { name: 'Laos', lat: 19.9, lng: 102.5 },
  { name: 'Myanmar', lat: 21.9, lng: 96.0, aliases: ['burma'] },
  { name: 'Malaysia', lat: 4.2, lng: 101.9, aliases: ['my'] },
  { name: 'Singapore', lat: 1.35, lng: 103.8, aliases: ['sg'] },
  { name: 'Indonesia', lat: -2.5, lng: 118.0, aliases: ['id'] },
  { name: 'Philippines', lat: 12.9, lng: 121.8, aliases: ['the philippines', 'ph'] },
  { name: 'Brunei', lat: 4.5, lng: 114.7 },
  { name: 'Kazakhstan', lat: 48.0, lng: 66.9 },
  { name: 'Uzbekistan', lat: 41.4, lng: 64.6 },
  { name: 'Kyrgyzstan', lat: 41.2, lng: 74.8 },
  { name: 'Tajikistan', lat: 38.9, lng: 71.3 },
  { name: 'Turkmenistan', lat: 38.9, lng: 59.6 },

  // Middle East
  { name: 'United Arab Emirates', lat: 24.0, lng: 54.3, aliases: ['uae', 'u.a.e.', 'u.a.e', 'emirates', 'dubai', 'abu dhabi'] },
  { name: 'Saudi Arabia', lat: 23.9, lng: 45.1, aliases: ['ksa', 'sa'] },
  { name: 'Qatar', lat: 25.4, lng: 51.2 },
  { name: 'Kuwait', lat: 29.3, lng: 47.5 },
  { name: 'Bahrain', lat: 26.0, lng: 50.6 },
  { name: 'Oman', lat: 21.5, lng: 55.9 },
  { name: 'Yemen', lat: 15.6, lng: 48.5 },
  { name: 'Iran', lat: 32.4, lng: 53.7 },
  { name: 'Iraq', lat: 33.2, lng: 43.7 },
  { name: 'Syria', lat: 34.8, lng: 39.0 },
  { name: 'Lebanon', lat: 33.9, lng: 35.9, aliases: ['lb'] },
  { name: 'Jordan', lat: 30.6, lng: 36.2 },
  { name: 'Israel', lat: 31.0, lng: 34.9 },
  { name: 'Palestine', lat: 31.9, lng: 35.2 },

  // Africa
  { name: 'Egypt', lat: 26.8, lng: 30.8, aliases: ['eg'] },
  { name: 'Morocco', lat: 31.8, lng: -7.1, aliases: ['ma'] },
  { name: 'Algeria', lat: 28.0, lng: 1.7 },
  { name: 'Tunisia', lat: 33.9, lng: 9.5 },
  { name: 'Libya', lat: 26.3, lng: 17.2 },
  { name: 'Nigeria', lat: 9.1, lng: 8.7, aliases: ['ng'] },
  { name: 'Ghana', lat: 7.9, lng: -1.0, aliases: ['gh'] },
  { name: 'Senegal', lat: 14.5, lng: -14.5 },
  { name: 'Ivory Coast', lat: 7.5, lng: -5.5, aliases: ["cote d'ivoire", "côte d'ivoire"] },
  { name: 'Cameroon', lat: 7.4, lng: 12.4 },
  { name: 'Kenya', lat: -0.02, lng: 37.9, aliases: ['ke'] },
  { name: 'Ethiopia', lat: 9.1, lng: 40.5 },
  { name: 'Tanzania', lat: -6.4, lng: 34.9 },
  { name: 'Uganda', lat: 1.4, lng: 32.3 },
  { name: 'Rwanda', lat: -1.9, lng: 29.9 },
  { name: 'South Africa', lat: -30.6, lng: 22.9, aliases: ['za', 'rsa'] },
  { name: 'Namibia', lat: -22.9, lng: 18.5 },
  { name: 'Botswana', lat: -22.3, lng: 24.7 },
  { name: 'Zimbabwe', lat: -19.0, lng: 29.2 },
  { name: 'Zambia', lat: -13.1, lng: 27.8 },
  { name: 'Mozambique', lat: -18.7, lng: 35.5 },
  { name: 'Angola', lat: -11.2, lng: 17.9 },
  { name: 'DR Congo', lat: -4.0, lng: 21.8, aliases: ['democratic republic of the congo', 'congo', 'drc'] },
  { name: 'Sudan', lat: 12.9, lng: 30.2 },
  { name: 'Madagascar', lat: -18.8, lng: 46.9 },
  { name: 'Mali', lat: 17.6, lng: -4.0 },
  { name: 'Mauritius', lat: -20.3, lng: 57.6 },

  // Oceania
  { name: 'Australia', lat: -25.3, lng: 133.8, aliases: ['au', 'aus'] },
  { name: 'New Zealand', lat: -41.5, lng: 172.5, aliases: ['nz', 'aotearoa'] },
  { name: 'Papua New Guinea', lat: -6.3, lng: 143.9 },
  { name: 'Fiji', lat: -17.7, lng: 178.1 },
];

// Major cities -> country mapping (used when user only entered city in location and no country)
const CITY_TO_COUNTRY: Record<string, string> = {
  // India
  mumbai: 'India', bombay: 'India', delhi: 'India', 'new delhi': 'India', bangalore: 'India',
  bengaluru: 'India', kolkata: 'India', calcutta: 'India', chennai: 'India', hyderabad: 'India',
  pune: 'India', jaipur: 'India', ahmedabad: 'India', kochi: 'India', goa: 'India',
  chandigarh: 'India', lucknow: 'India', indore: 'India', bhopal: 'India', varanasi: 'India',
  // USA
  'new york': 'United States', nyc: 'United States', brooklyn: 'United States', manhattan: 'United States',
  'los angeles': 'United States', hollywood: 'United States', 'san francisco': 'United States',
  chicago: 'United States', austin: 'United States', seattle: 'United States', boston: 'United States',
  miami: 'United States', atlanta: 'United States', nashville: 'United States', portland: 'United States',
  denver: 'United States', philadelphia: 'United States', detroit: 'United States', houston: 'United States',
  dallas: 'United States', washington: 'United States', 'new orleans': 'United States',
  california: 'United States', texas: 'United States', florida: 'United States',
  // UK
  london: 'United Kingdom', manchester: 'United Kingdom', edinburgh: 'United Kingdom',
  glasgow: 'United Kingdom', bristol: 'United Kingdom', liverpool: 'United Kingdom',
  birmingham: 'United Kingdom', oxford: 'United Kingdom', cambridge: 'United Kingdom',
  // Europe
  berlin: 'Germany', munich: 'Germany', hamburg: 'Germany', frankfurt: 'Germany', cologne: 'Germany',
  paris: 'France', lyon: 'France', marseille: 'France',
  amsterdam: 'Netherlands', rotterdam: 'Netherlands',
  rome: 'Italy', milan: 'Italy', venice: 'Italy', florence: 'Italy', naples: 'Italy',
  madrid: 'Spain', barcelona: 'Spain', valencia: 'Spain', seville: 'Spain',
  lisbon: 'Portugal', porto: 'Portugal',
  vienna: 'Austria', zurich: 'Switzerland', geneva: 'Switzerland',
  brussels: 'Belgium', antwerp: 'Belgium',
  stockholm: 'Sweden', copenhagen: 'Denmark', oslo: 'Norway', helsinki: 'Finland', reykjavik: 'Iceland',
  prague: 'Czech Republic', warsaw: 'Poland', krakow: 'Poland', budapest: 'Hungary',
  athens: 'Greece', dublin: 'Ireland', tbilisi: 'Georgia', istanbul: 'Turkey',
  // Middle East
  beirut: 'Lebanon', dubai: 'United Arab Emirates', 'abu dhabi': 'United Arab Emirates',
  doha: 'Qatar', riyadh: 'Saudi Arabia', amman: 'Jordan', tehran: 'Iran',
  // Asia
  tokyo: 'Japan', kyoto: 'Japan', osaka: 'Japan',
  seoul: 'South Korea', busan: 'South Korea',
  beijing: 'China', shanghai: 'China', shenzhen: 'China',
  taipei: 'Taiwan', bangkok: 'Thailand', hanoi: 'Vietnam', 'ho chi minh': 'Vietnam',
  manila: 'Philippines', jakarta: 'Indonesia', bali: 'Indonesia', 'kuala lumpur': 'Malaysia',
  lahore: 'Pakistan', karachi: 'Pakistan', islamabad: 'Pakistan', dhaka: 'Bangladesh',
  colombo: 'Sri Lanka', kathmandu: 'Nepal',
  // Americas
  toronto: 'Canada', montreal: 'Canada', vancouver: 'Canada', ottawa: 'Canada', calgary: 'Canada',
  'mexico city': 'Mexico', guadalajara: 'Mexico', oaxaca: 'Mexico',
  'sao paulo': 'Brazil', 'são paulo': 'Brazil', 'rio de janeiro': 'Brazil',
  'buenos aires': 'Argentina', bogota: 'Colombia', bogotá: 'Colombia', medellin: 'Colombia',
  santiago: 'Chile', lima: 'Peru',
  // Africa
  lagos: 'Nigeria', abuja: 'Nigeria', nairobi: 'Kenya', cairo: 'Egypt',
  'cape town': 'South Africa', johannesburg: 'South Africa', accra: 'Ghana',
  marrakech: 'Morocco', casablanca: 'Morocco', dakar: 'Senegal', 'addis ababa': 'Ethiopia',
  // Oceania
  sydney: 'Australia', melbourne: 'Australia', brisbane: 'Australia', perth: 'Australia',
  auckland: 'New Zealand', wellington: 'New Zealand',
};

// Build fast lookup maps
const COUNTRY_LOOKUP = new Map<string, CountryCoord>();
COUNTRIES_LIST.forEach((c) => {
  const coord: CountryCoord = { name: c.name, lat: c.lat, lng: c.lng };
  COUNTRY_LOOKUP.set(c.name.toLowerCase(), coord);
  (c.aliases || []).forEach((alias) => {
    COUNTRY_LOOKUP.set(alias.toLowerCase(), coord);
  });
});

function lookupCountryString(raw?: string | null): CountryCoord | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;

  // 1. Direct exact match on full string
  const direct = COUNTRY_LOOKUP.get(cleaned);
  if (direct) return direct;

  // 2. Check comma/slash/dash-separated parts from right to left (e.g. "Brooklyn, NY, USA" -> "usa")
  const parts = cleaned.split(/[,/|\-–—]+/).map((p) => p.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i];
    const match = COUNTRY_LOOKUP.get(part);
    if (match) return match;
  }

  // 3. Check city-to-country dictionary on parts
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const cityCountry = CITY_TO_COUNTRY[part];
    if (cityCountry) {
      const match = COUNTRY_LOOKUP.get(cityCountry.toLowerCase());
      if (match) return match;
    }
  }

  // 4. Substring check for longer country names (4+ chars) to avoid false short-code hits
  for (const c of COUNTRIES_LIST) {
    const lc = c.name.toLowerCase();
    if (lc.length >= 4 && cleaned.includes(lc)) {
      return { name: c.name, lat: c.lat, lng: c.lng };
    }
  }

  // 5. Substring check for major cities (4+ chars)
  for (const [city, countryName] of Object.entries(CITY_TO_COUNTRY)) {
    if (city.length >= 4 && cleaned.includes(city)) {
      const match = COUNTRY_LOOKUP.get(countryName.toLowerCase());
      if (match) return match;
    }
  }

  return null;
}

/**
 * Resolves a practitioner's map coordinates strictly by their country first,
 * then by parsing their location string, and finally falling back to stored lat/lng.
 * This ensures someone from USA always lands accurately on USA, India on India, etc.
 */
export function resolveProfileCountryCoords(
  country?: string | null,
  location?: string | null,
  fallbackLat?: number | null,
  fallbackLng?: number | null
): { countryName: string; lat: number; lng: number } {
  // 1. Primary: match explicitly by country field
  const byCountry = lookupCountryString(country);
  if (byCountry) {
    return { countryName: byCountry.name, lat: byCountry.lat, lng: byCountry.lng };
  }

  // 2. Secondary: infer country from location field (e.g. "Mumbai", "New York, USA", "Tbilisi")
  const byLocation = lookupCountryString(location);
  if (byLocation) {
    return { countryName: byLocation.name, lat: byLocation.lat, lng: byLocation.lng };
  }

  // 3. Fallback: stored lat/lng if valid
  if (
    typeof fallbackLat === 'number' &&
    typeof fallbackLng === 'number' &&
    !Number.isNaN(fallbackLat) &&
    !Number.isNaN(fallbackLng) &&
    (fallbackLat !== 0 || fallbackLng !== 0)
  ) {
    return {
      countryName: (country || location || 'Global').trim(),
      lat: fallbackLat,
      lng: fallbackLng,
    };
  }

  // 4. Safe default
  return { countryName: (country || 'India').trim(), lat: 22.5, lng: 79.0 };
}
