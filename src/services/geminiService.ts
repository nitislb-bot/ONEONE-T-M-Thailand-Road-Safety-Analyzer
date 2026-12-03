export interface BlackSpot {
  locationName: string;
  latitude: number;
  longitude: number;
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
  accidentCount: number;
  injuryCount: number;
  fatalityCount: number;
  riskFactors: string[];
  recommendation: string;
  confirmations?: number;
  comments?: { text: string; timestamp: number }[];
}

export interface Accident {
  id: string;
  locationName: string;
  latitude: number;
  longitude: number;
  type: string;
  severity: 'Minor' | 'Major' | 'Fatal';
  timestamp: string;
  description: string;
  aiSummary?: string;
  avoidanceTip?: string;
  confirmations?: number;
  comments?: { text: string; timestamp: number }[];
}

export interface SafetyAnalysis {
  id?: string;
  timestamp?: number;
  province?: string;
  district?: string;
  workOrderName?: string;
  createdBy?: string;
  lastUpdatedBy?: string;
  customRiskFactors?: string[];
  overallRisk: 'Low' | 'Medium' | 'High' | 'Critical';
  summary: string;
  historicalDataSummary?: string;
  blackSpots: BlackSpot[];
  recentAccidents: Accident[];
  isQuotaFallback?: boolean;
  quotaNotice?: string;
}

export interface HazardRiskAssessment {
  spotName: string;
  hazardType: string;
  likelihood: number; // 1 to 5
  severity: number;   // 1 to 5
  score: number;      // likelihood * severity (1-25)
  level: 'Low' | 'Medium' | 'High';
  mitigation: string;
}

export interface ThaiRscData {
  databaseName: string;
  province: string;
  historicalAccidentSummary: string;
  blackSpotHighway: string;
  casualtyRate: string;
  primaryRiskFactor: string;
}

export interface RiskMatrixData {
  likelihood: number; // 1-5 (Rare, Unlikely, Possible, Likely, Almost Certain)
  severity: number;   // 1-5 (Insignificant, Minor, Moderate, Major, Catastrophic)
  score: number;      // likelihood * severity (1-25)
  level: 'Low' | 'Medium' | 'High';
  summary: string;
  thaiRsc: ThaiRscData;
  hazardAssessments: HazardRiskAssessment[];
}

export interface JourneySafetyReport {
  id?: string;
  timestamp?: number;
  createdBy?: string;
  origin: string;
  destination: string;
  distanceKm?: number;
  estimatedDuration?: string;
  waypoints?: string[];
  routePath?: { lat: number; lng: number }[];
  routeSegments?: { lat: number; lng: number }[][];
  routeSummary: string;
  overallSafetyRating: 'Safe' | 'Caution' | 'High Risk';
  weatherAlerts: { condition: string; impact: string; severity: 'Low' | 'Medium' | 'High' }[];
  trafficConditions: { location: string; status: string; delayMinutes: number }[];
  hazardsOnRoute: { 
    location: string; 
    hazardType: string; 
    description: string; 
    lat: number; 
    lng: number;
    accidentCases?: number;
    roadDirection?: string;
    directionBadge?: string;
    roadAndSoi?: string;
    nearbyBuilding?: string;
    fullAddress?: string;
    severityLevel?: 'Low' | 'Medium' | 'High' | 'Critical';
    mitigationAdvice?: string;
  }[];
  saferAlternative?: { description: string; reasoning: string };
  adviseForDriver: string;
  riskMatrix?: RiskMatrixData;
  originCoords?: { lat: number; lng: number };
  destCoords?: { lat: number; lng: number };
  roadNames?: string[];
  routeSource?: 'google_routes' | 'osrm' | 'ai';
  googleMapsLink?: string;
  isAiGenerated?: boolean;
  requestedHazardCount?: number;
  lastUpdatedBy?: string;
  isQuotaFallback?: boolean;
  quotaNotice?: string;
}

export interface CoachingModule {
  title: string;
  category: 'Technique' | 'Awareness' | 'Equipment' | 'Mental';
  tips: string[];
  trainingSteps: string[];
  riskRelation: string;
}

export interface RiskSpot {
  locationName: string;
  latitude: number;
  longitude: number;
  hazardType: string;
  mitigationStrategy: string;
  preventionAdvice: string;
  accidentCount: number;
  injuryCount: number;
  fatalityCount: number;
  severityTrend: { year: number; severity: number }[];
}

export interface DriverCoachingReport {
  id?: string;
  timestamp?: number;
  createdBy?: string;
  locationContext?: string;
  summary: string;
  riskProfile: string;
  investigationDetails: string;
  mitigationPlan: string;
  preventionStrategies: string;
  modules: CoachingModule[];
  personalizedChecklist: string[];
  highRiskSpots: RiskSpot[];
}

export interface GoogleAreaPlace {
  name: string;
  roadAndSoi?: string;
  nearbyBuilding?: string;
  formattedAddress?: string;
  lat: number;
  lng: number;
}

export interface GoogleAreaContext {
  centerCoords?: { lat: number; lng: number };
  formattedAddress?: string;
  provinceName?: string;
  districtName?: string;
  nearbyPlaces?: GoogleAreaPlace[];
}

export async function analyzeArea(
  province: string, 
  district: string,
  historicalData?: string,
  customRiskFactors?: string[],
  googleAreaContext?: GoogleAreaContext
): Promise<SafetyAnalysis> {
  const response = await fetch('/api/analyze-area', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ province, district, historicalData, customRiskFactors, googleAreaContext }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unable to generate a valid safety analysis.' }));
    throw new Error(errorData.error || 'Unable to generate a valid safety analysis. Please try again.');
  }

  return response.json();
}

export async function getDetailedAccidentReport(
  province: string,
  district: string,
  accidents: Accident | Accident[],
  language: 'English' | 'Thai' = 'English'
): Promise<string> {
  const response = await fetch('/api/detailed-accident-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ province, district, accidents, language }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unable to generate a detailed report at this time.' }));
    throw new Error(errorData.error || 'Unable to generate a detailed report at this time.');
  }

  const data = await response.json();
  return data.report || 'Unable to generate a detailed report at this time.';
}

export async function analyzeAccidentTrends(
  province: string,
  district: string,
  accidents: Accident[]
): Promise<string> {
  if (accidents.length === 0) return 'No accident data available for trend analysis.';

  const response = await fetch('/api/accident-trends', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ province, district, accidents }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unable to generate trend analysis.' }));
    throw new Error(errorData.error || 'Unable to generate trend analysis.');
  }

  const data = await response.json();
  return data.analysis || 'Unable to generate trend analysis.';
}

export async function getDriverCoaching(
  analysis: SafetyAnalysis,
  journeyPlan?: JourneySafetyReport
): Promise<DriverCoachingReport> {
  const response = await fetch('/api/driver-coaching', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analysis, journeyPlan }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Driver Coaching Service is temporarily unavailable.' }));
    throw new Error(errorData.error || 'Driver Coaching Service is temporarily unavailable.');
  }

  return response.json();
}

export interface NearbyLandmarkContext {
  name: string;
  road?: string;
  soi?: string;
  roadAndSoi?: string;
  nearbyBuilding?: string;
  subdistrict?: string;
  district?: string;
  formattedAddress?: string;
  lat: number;
  lng: number;
}

export interface RouteCheckpointContext {
  index: number;
  lat: number;
  lng: number;
  routeRoadName: string;
  roadAndSoi: string;
  nearbyBuilding?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  fullAddress?: string;
}

export interface GoogleRouteContext {
  routePath?: { lat: number; lng: number }[];
  originCoords?: { lat: number; lng: number };
  destCoords?: { lat: number; lng: number };
  distanceKm?: number;
  estimatedDuration?: string;
  roadNames?: string[];
  roadSegments?: { roadName: string; instruction: string; midLat: number; midLng: number }[];
  routeCheckpoints?: RouteCheckpointContext[];
  nearbyLandmarks?: NearbyLandmarkContext[];
}

export async function resolveGoogleMapsLink(url: string): Promise<{
  resolvedUrl: string;
  origin: string;
  destination: string;
  coords: { lat: number; lng: number }[];
}> {
  const response = await fetch('/api/resolve-maps-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    return { resolvedUrl: url, origin: '', destination: '', coords: [] };
  }
  return response.json();
}

export async function getJourneySafetyPlan(
  origin: string,
  destination: string,
  waypoints: string[] = [],
  departureTime?: string,
  areaAnalysisContext?: SafetyAnalysis,
  googleMapsLink?: string,
  hazardCount: number = 4,
  googleRouteContext?: GoogleRouteContext
): Promise<JourneySafetyReport> {
  const safeHazardCount = Math.min(10, Math.max(4, Math.round(hazardCount || 4)));
  const response = await fetch('/api/journey-safety-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin,
      destination,
      waypoints,
      departureTime,
      areaAnalysisContext,
      googleMapsLink,
      hazardCount: safeHazardCount,
      googleRouteContext,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Safety Dispatcher is unavailable.' }));
    throw new Error(errorData.error || 'Safety Dispatcher is unavailable.');
  }

  return response.json();
}

export interface ThaiRscLiveStats {
  yearLabel: string;
  asOfDate: string;
  todayFatalities: number;
  todayInjuries: number;
  todayAccidents: number;
  yearlyFatalities: number;
  yearlyInjuries: number;
  yearlyAccidents: number;
  topVehicleType: string;
  peakRiskHours: string;
  topRiskProvinces: string[];
  highlights: string[];
  sourceUrl: string;
  fetchedAt: string;
  isLiveSearch: boolean;
  dataSourceNote: string;
}

export async function fetchLatestThaiRscStats(forceRefresh = false): Promise<ThaiRscLiveStats> {
  const url = forceRefresh ? '/api/thairsc-stats?refresh=true' : '/api/thairsc-stats';
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Unable to load latest ThaiRSC statistics.');
  }
  return response.json();
}

