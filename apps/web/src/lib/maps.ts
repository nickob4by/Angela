import type { Clinic } from '../types';

function safeHttpUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function cleanAddressForQuery(address: string): string {
  return address
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /^\s*(?:\d+(?:st|nd|rd|th)|ground|g\/f|upper|lower|unit|suite|room|flr\.?|floor)\b[^,]*,\s*/i,
      '',
    )
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

function extractCoordsFromMapsUrl(urlStr: string): { lat: string; lng: string } | null {
  // Matches !3d<lat>!4d<lng> (exact Google Maps pin coordinates)
  const pinMatch = urlStr.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) return { lat: pinMatch[1], lng: pinMatch[2] };

  // Matches @<lat>,<lng> (viewport coordinates)
  const atMatch = urlStr.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: atMatch[1], lng: atMatch[2] };

  // Matches ?q=<lat>,<lng> or ?ll=<lat>,<lng>
  try {
    const parsed = new URL(urlStr);
    const param = parsed.searchParams.get('q') || parsed.searchParams.get('ll') || '';
    const coordMatch = param.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/);
    if (coordMatch) return { lat: coordMatch[1], lng: coordMatch[2] };
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function getClinicMapLinks(clinic: Pick<Clinic, 'name' | 'address' | 'mapUrl'>): {
  embedUrl: string;
  directionsUrl: string;
  openUrl: string;
} {
  const cleanedAddress = cleanAddressForQuery(clinic.address);
  const fallbackQuery = [clinic.name, cleanedAddress || clinic.address]
    .filter(Boolean)
    .join(', ');
  const encodedQuery = encodeURIComponent(fallbackQuery);

  const safeCustomUrl = clinic.mapUrl ? safeHttpUrl(clinic.mapUrl) : null;
  const openUrl =
    safeCustomUrl ?? `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;
  const directionsUrl =
    safeCustomUrl ?? `https://www.google.com/maps/dir/?api=1&destination=${encodedQuery}`;

  let embedUrl = `https://www.google.com/maps?q=${encodedQuery}&z=16&output=embed`;

  if (safeCustomUrl) {
    const isHttpsEmbed =
      safeCustomUrl.startsWith('https://') &&
      (safeCustomUrl.includes('google.com/maps/embed') ||
        /[?&]output=embed(?:&|$)/.test(safeCustomUrl));
    if (isHttpsEmbed) {
      embedUrl = safeCustomUrl;
    } else {
      const coords = extractCoordsFromMapsUrl(safeCustomUrl);
      if (coords) {
        embedUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lng}&z=16&output=embed`;
      }
    }
  }

  return { embedUrl, directionsUrl, openUrl };
}
