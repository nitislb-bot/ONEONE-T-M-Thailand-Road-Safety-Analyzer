export interface ThaiPlaceDetail {
  name: string;
  road: string;
  soi: string;
  roadAndSoi: string;
  nearbyBuilding: string;
  subdistrict: string;
  district: string;
  province: string;
  formattedAddress: string;
  lat: number;
  lng: number;
}

export interface RouteRoadSegment {
  roadName: string;
  instruction: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  midLat: number;
  midLng: number;
}

export interface ReverseGeocodedRoad {
  road: string;
  soi: string;
  roadAndSoi: string;
  subdistrict: string;
  district: string;
  province: string;
  formattedAddress: string;
}

export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function findClosestPointOnPath(
  pt: { lat: number; lng: number },
  path: { lat: number; lng: number }[]
): { point: { lat: number; lng: number }; distanceMeters: number; index: number } | null {
  if (!path || path.length === 0) return null;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number') continue;
    const d = haversineDistanceMeters(pt, p);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestDist < Infinity
    ? { point: path[bestIdx], distanceMeters: bestDist, index: bestIdx }
    : null;
}

function readCoordPair(loc: any): { lat: number; lng: number } | null {
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || isNaN(lat) || isNaN(lng)) {
    return null;
  }
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

export function extractRoadNameFromInstruction(rawInstr: string): string {
  if (!rawInstr || typeof rawInstr !== 'string') return '';
  const clean = rawInstr
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';

  // Match explicit Thai or English road/highway/soi identifiers inside turn instructions
  const explicitMatch = clean.match(
    /(?:ทางหลวงแผ่นดิน(?:หมายเลข)?|ทางหลวงชนบท(?:หมายเลข)?|ทางหลวง(?:หมายเลข)?|ถนน|ถ\.|ทล\.|ทางพิเศษ|มอเตอร์เวย์|ซอย|ซ\.|ทางคู่ขนาน)\s*[ก-๙a-zA-Z0-9./-]+(?:\s+[ก-๙a-zA-Z0-9./-]+){0,2}/i
  );
  if (explicitMatch) {
    let candidate = explicitMatch[0].trim();
    candidate = candidate
      .replace(/\s+(?:ไปยัง|เพื่อไปยัง|มุ่งหน้า|ไปทาง|เข้าสู่|ระยะทาง|และ|แล้ว).*$/i, '')
      .trim();
    if (candidate.length >= 3) return candidate;
  }

  const ontoMatch = clean.match(
    /(?:เข้าสู่|ไปตาม|ใช้ถนน|ใช้เส้นทาง|บน|onto|on|along)\s+([^,()]+?)(?:\s+(?:ไปยัง|มุ่งหน้า|toward|for|ระยะทาง)|$)/i
  );
  if (ontoMatch && ontoMatch[1]) {
    const candidate = ontoMatch[1].trim();
    if (candidate.length >= 3 && !/^(ซ้าย|ขวา|ตรงไป|left|right|straight)$/i.test(candidate)) {
      return candidate;
    }
  }

  const engRoadMatch = clean.match(
    /\b[A-Za-z0-9.-]+(?:\s+[A-Za-z0-9.-]+){0,3}\s+(?:Rd|Road|St|Street|Ave|Avenue|Hwy|Highway|Soi|Alley|Route)\b\.?/i
  );
  if (engRoadMatch) return engRoadMatch[0].trim();

  return '';
}

export function extractRoadSegmentsFromGoogleRoute(legs: any[]): RouteRoadSegment[] {
  if (!Array.isArray(legs)) return [];
  const segments: RouteRoadSegment[] = [];

  for (const leg of legs) {
    const steps = Array.isArray(leg?.steps) ? leg.steps : [];
    for (const st of steps) {
      const instrRaw = st?.navigationInstruction?.instructions;
      const cleanInstr =
        typeof instrRaw === 'string'
          ? instrRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
          : '';
      const roadName = extractRoadNameFromInstruction(cleanInstr);

      let start = readCoordPair(st?.startLocation);
      let end = readCoordPair(st?.endLocation);
      if ((!start || !end) && Array.isArray(st?.path) && st.path.length > 0) {
        if (!start) start = readCoordPair(st.path[0]);
        if (!end) end = readCoordPair(st.path[st.path.length - 1]);
      }
      if (!start && end) start = end;
      if (!end && start) end = start;
      if (!start || !end) continue;

      if (!roadName && !cleanInstr) continue;

      segments.push({
        roadName: roadName || cleanInstr.slice(0, 60),
        instruction: cleanInstr,
        startLat: start.lat,
        startLng: start.lng,
        endLat: end.lat,
        endLng: end.lng,
        midLat: Number(((start.lat + end.lat) / 2).toFixed(6)),
        midLng: Number(((start.lng + end.lng) / 2).toFixed(6)),
      });
    }
  }

  return segments;
}

export function findNearestRouteRoadSegment(
  lat: number,
  lng: number,
  segments: RouteRoadSegment[]
): RouteRoadSegment | null {
  if (!segments || segments.length === 0 || isNaN(lat) || isNaN(lng)) return null;
  let best: RouteRoadSegment | null = null;
  let bestDist = Infinity;
  const pt = { lat, lng };
  for (const seg of segments) {
    const dMid = haversineDistanceMeters(pt, { lat: seg.midLat, lng: seg.midLng });
    const dStart = haversineDistanceMeters(pt, { lat: seg.startLat, lng: seg.startLng });
    const dEnd = haversineDistanceMeters(pt, { lat: seg.endLat, lng: seg.endLng });
    const d = Math.min(dMid, dStart, dEnd);
    if (d < bestDist) {
      bestDist = d;
      best = seg;
    }
  }
  return best;
}

export function normalizeRoadToken(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/ถนน|ถ\.|ทางหลวงแผ่นดินหมายเลข|ทางหลวงชนบทหมายเลข|ทางหลวงหมายเลข|ทางหลวง|ทล\.|ซอย|ซ\.|แยก|road|rd\.?|highway|hwy|route|soi|alley/gi, ' ')
    .replace(/[()\[\],./\-:;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function doesLocationMatchRoad(locationText: string, expectedRoadName: string): boolean {
  if (!locationText || !expectedRoadName) return false;
  const normLoc = normalizeRoadToken(locationText);
  const normExp = normalizeRoadToken(expectedRoadName);
  if (!normLoc || !normExp) return false;

  if (normLoc.includes(normExp) || normExp.includes(normLoc)) return true;

  // Match highway route numbers like 4, 41, 408, 414, 12, 35, 304
  const expNums: string[] = expectedRoadName.match(/\b\d{1,4}\b/g) ?? [];
  const locNums: string[] = locationText.match(/\b\d{1,4}\b/g) ?? [];
  if (expNums.length > 0 && expNums.some((n) => locNums.includes(n))) {
    return true;
  }

  // Match significant multi-character words (e.g. กาญจนวนิช, เพชรเกษม, ลพบุรีราเมศวร์, sukhumvit)
  const expWords = normExp.split(' ').filter((w) => w.length >= 3);
  if (expWords.some((w) => normLoc.includes(w))) {
    return true;
  }

  return false;
}

export async function reverseGeocodeRoadAtPoint(
  geocoder: google.maps.Geocoder | null | undefined,
  lat: number,
  lng: number,
  locale: string = 'th'
): Promise<ReverseGeocodedRoad | null> {
  if (!geocoder || isNaN(lat) || isNaN(lng)) return null;
  try {
    const res = await geocoder.geocode({
      location: { lat, lng },
      language: locale,
    });
    const results = res?.results || [];
    if (results.length === 0) return null;

    let road = '';
    let subdistrict = '';
    let district = '';
    let province = '';
    let formattedAddress = results[0]?.formatted_address || '';

    // Inspect results prioritizing route-level matches first
    const ordered = [
      ...results.filter((r) => r.types?.includes('route') || r.types?.includes('street_address')),
      ...results,
    ];

    for (const r of ordered) {
      for (const c of r.address_components || []) {
        const types = c.types || [];
        const txt = (c.long_name || c.short_name || '').trim();
        if (!txt) continue;
        if (!road && types.includes('route')) road = txt;
        if (
          !subdistrict &&
          (types.includes('sublocality_level_2') ||
            types.includes('administrative_area_level_3') ||
            types.includes('sublocality'))
        ) {
          subdistrict = txt;
        }
        if (
          !district &&
          (types.includes('sublocality_level_1') ||
            types.includes('administrative_area_level_2') ||
            types.includes('locality'))
        ) {
          district = txt;
        }
        if (!province && types.includes('administrative_area_level_1')) {
          province = txt;
        }
      }
      if (road && formattedAddress === (results[0]?.formatted_address || '') && r.formatted_address) {
        formattedAddress = r.formatted_address;
      }
      if (road && subdistrict && district && province) break;
    }

    const soiMatch = `${road} ${formattedAddress}`.match(/(?:ซอย|ซ\.|Soi)\s*[ก-๙a-zA-Z0-9./-]+(?:\s+\d+)?/i);
    const soi = soiMatch && !road.includes(soiMatch[0].trim()) ? soiMatch[0].trim() : '';

    if (!road && formattedAddress) {
      const roadMatch = formattedAddress.match(
        /(?:ถนน|ถ\.|ทางหลวง(?:แผ่นดิน|ชนบท)?(?:\s*หมายเลข)?|ทล\.|Highway|Rd\.?|Road)\s*[ก-๙a-zA-Z0-9./-]+(?:\s+[ก-๙a-zA-Z0-9./-]+)?/i
      );
      if (roadMatch) road = roadMatch[0].trim();
    }

    const roadAndSoi = [road, soi].filter(Boolean).join(' ') || [subdistrict, district].filter(Boolean).join(' ');

    return {
      road,
      soi,
      roadAndSoi,
      subdistrict,
      district,
      province,
      formattedAddress,
    };
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('OVER_QUERY_LIMIT') ||
      err?.status === 429
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    return null;
  }
}

export function extractThaiAddressDetails(
  place: google.maps.places.Place,
  fallbackCoord?: { lat: number; lng: number }
): ThaiPlaceDetail {
  const name = (place.displayName || '').trim();
  const formattedAddress = (place.formattedAddress || '').trim();
  const comps = place.addressComponents || [];

  let road = '';
  let subdistrict = '';
  let district = '';
  let province = '';
  let premise = '';

  for (const c of comps) {
    const types = c.types || [];
    const txt = (c.longText || c.shortText || '').trim();
    if (!txt) continue;
    if (!road && types.includes('route')) road = txt;
    if (!premise && (types.includes('premise') || types.includes('subpremise'))) premise = txt;
    if (
      !subdistrict &&
      (types.includes('sublocality_level_2') ||
        types.includes('administrative_area_level_3') ||
        types.includes('sublocality'))
    ) {
      subdistrict = txt;
    }
    if (
      !district &&
      (types.includes('sublocality_level_1') ||
        types.includes('administrative_area_level_2') ||
        types.includes('locality'))
    ) {
      district = txt;
    }
    if (!province && types.includes('administrative_area_level_1')) {
      province = txt;
    }
  }

  const combinedText = `${name} ${formattedAddress}`;
  const soiMatch = combinedText.match(/(?:ซอย|ซ\.|Soi)\s*[ก-๙a-zA-Z0-9./-]+(?:\s+\d+)?/i);
  const soi = soiMatch ? soiMatch[0].trim() : '';

  if (!road) {
    const roadMatch = formattedAddress.match(
      /(?:ถนน|ถ\.|ทางหลวง(?:แผ่นดิน|ชนบท)?(?:\s*หมายเลข)?|ทล\.|Highway|Rd\.?|Road)\s*[ก-๙a-zA-Z0-9./-]+(?:\s+[ก-๙a-zA-Z0-9./-]+)?/i
    );
    if (roadMatch) road = roadMatch[0].trim();
  }

  // Avoid duplicating soi if road already contains it
  const cleanSoi = soi && road.includes(soi) ? '' : soi;
  const roadParts = [road, cleanSoi].filter(Boolean);
  const roadAndSoi =
    roadParts.length > 0
      ? roadParts.join(' ')
      : [subdistrict, district].filter(Boolean).join(' ');

  const buildingLabel = premise && name && !name.includes(premise)
    ? `${name} (${premise})`
    : name || premise;

  const rawLoc: any = place.location;
  const lat = rawLoc
    ? Number((typeof rawLoc.lat === 'function' ? rawLoc.lat() : rawLoc.lat).toFixed(6))
    : fallbackCoord?.lat || 0;
  const lng = rawLoc
    ? Number((typeof rawLoc.lng === 'function' ? rawLoc.lng() : rawLoc.lng).toFixed(6))
    : fallbackCoord?.lng || 0;

  return {
    name,
    road,
    soi: cleanSoi,
    roadAndSoi,
    nearbyBuilding: buildingLabel,
    subdistrict,
    district,
    province,
    formattedAddress,
    lat,
    lng,
  };
}

export async function lookupNearestGooglePlace(
  placesLib: google.maps.PlacesLibrary | null | undefined,
  lat: number,
  lng: number,
  locale: string = 'th',
  preferredRoadName?: string
): Promise<ThaiPlaceDetail | null> {
  if (!placesLib || isNaN(lat) || isNaN(lng)) return null;

  const searchRadius = async (radius: number): Promise<ThaiPlaceDetail | null> => {
    const res = await placesLib.Place.searchNearby({
      fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'],
      locationRestriction: { center: { lat, lng }, radius },
      rankPreference: 'DISTANCE',
      maxResultCount: 6,
      language: locale,
      region: 'th',
    });
    const list = res?.places || [];
    if (list.length === 0) return null;

    let bestDetail: ThaiPlaceDetail | null = null;
    let bestScore = -Infinity;

    for (const candidate of list) {
      const detail = extractThaiAddressDetails(candidate, { lat, lng });
      const dist = haversineDistanceMeters({ lat, lng }, { lat: detail.lat, lng: detail.lng });
      let score = -dist / 100;
      if (detail.roadAndSoi) score += 3;
      if (detail.nearbyBuilding) score += 2;
      if (
        preferredRoadName &&
        doesLocationMatchRoad(`${detail.roadAndSoi} ${detail.formattedAddress}`, preferredRoadName)
      ) {
        score += 12;
      }
      if (score > bestScore) {
        bestScore = score;
        bestDetail = detail;
      }
    }
    return bestDetail;
  };

  try {
    const near = await searchRadius(200);
    if (near) return near;
    return await searchRadius(650);
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.includes('OVER_QUERY_LIMIT') ||
      err?.status === 429
    ) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    return null;
  }
}
