
import { Stop } from '../types';
import { WAREHOUSE_LOCATION } from '../constants';

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

const generateId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const geocodeCache = new Map<string, { lat: number; lng: number }>();

const cleanStreetAddress = (addr: string): string => {
  let s = (addr || '').trim();
  // Remove unit/suite/apartment suffixes (e.g., "#19", "UNIT E", "STE 100")
  s = s.replace(/\s+(?:#|UNIT|STE|SUITE|APT|BLDG|DEPT|SPC|SPACE)\b.*$/i, '');
  s = s.replace(/\s*#.*$/, '');
  // Collapse space inside ordinal street numbers (e.g., "9 TH" -> "9TH")
  s = s.replace(/\b(\d+)\s+(ST|ND|RD|TH)\b/gi, '$1$2');
  // Normalize common truncated street suffixes from CRM exports
  s = s.replace(/\bBLV\.?\b/gi, 'BLVD');
  s = s.replace(/\bBL\.?\b/gi, 'BLVD');
  s = s.replace(/\bSANTA FE SPRING\b/gi, 'SANTA FE SPRINGS');
  return s.replace(/\s+/g, ' ').trim();
};

/**
 * Geocode a single query string using Nominatim (OpenStreetMap)
 */
const geocodeAddress = async (address: string): Promise<{lat: number, lng: number} | null> => {
  try {
    const url = new URL(NOMINATIM_URL);
    url.searchParams.append('q', address);
    url.searchParams.append('format', 'json');
    url.searchParams.append('limit', '1');
    url.searchParams.append('countrycodes', 'us');

    const res = await fetch(url.toString());

    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.length > 0) {
      return {
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon)
      };
    }
  } catch (error) {
    console.error('Geocoding error for address:', address, error);
  }
  return null;
};

/**
 * Geocode a stop with progressive address normalization and fallbacks
 */
export const geocodeStopLocation = async (
  stop: Pick<Stop, 'address' | 'city' | 'state' | 'zip'>
): Promise<{ lat: number; lng: number } | null> => {
  const rawKey = `${stop.address}|${stop.city}|${stop.state}|${stop.zip}`.toLowerCase();
  if (geocodeCache.has(rawKey)) {
    return geocodeCache.get(rawKey)!;
  }

  const street = cleanStreetAddress(stop.address);
  const city = (stop.city || '').trim();
  const state = (stop.state || 'CA').trim();
  const zip5 = (stop.zip || '').trim().split('-')[0];

  const candidateQueries = Array.from(
    new Set(
      [
        `${street}, ${city}, ${state} ${zip5}`.trim(),
        zip5 ? `${street}, ${state} ${zip5}`.trim() : '',
        `${street}, ${city}, ${state}`.trim(),
        city && zip5 ? `${city}, ${state} ${zip5}`.trim() : '',
        zip5 ? `${zip5}, ${state}, USA` : '',
      ].filter(Boolean)
    )
  );

  for (const query of candidateQueries) {
    const coords = await geocodeAddress(query);
    // Respect OpenStreetMap Nominatim rate limit (1 req/sec)
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (coords) {
      geocodeCache.set(rawKey, coords);
      return coords;
    }
  }

  return null;
};

/**
 * Checks whether a delivery stop is missing coordinates or sitting on the random Warehouse fallback
 */
export const hasFallbackCoordinates = (stop: Stop): boolean => {
  const isWillCall =
    stop.routeId.toLowerCase().includes('pickup') ||
    stop.routeId.toLowerCase().includes('call') ||
    stop.orders?.some(o =>
      o.RouteName?.toLowerCase().includes('will call') ||
      o.ShipMethod?.toLowerCase().includes('will call')
    );
  if (isWillCall) return false;
  if (typeof stop.lat !== 'number' || typeof stop.lng !== 'number' || isNaN(stop.lat) || isNaN(stop.lng)) {
    return true;
  }
  return (
    Math.abs(stop.lat - WAREHOUSE_LOCATION.lat) <= 0.002 &&
    Math.abs(stop.lng - WAREHOUSE_LOCATION.lng) <= 0.002
  );
};

/**
 * Re-geocodes any delivery stops in the list that currently have missing or fallback warehouse coordinates
 */
export const ensureStopsGeocoded = async (stops: Stop[]): Promise<Stop[]> => {
  const updated: Stop[] = [];
  for (const stop of stops) {
    if (hasFallbackCoordinates(stop)) {
      const coords = await geocodeStopLocation(stop);
      if (coords) {
        updated.push({ ...stop, lat: coords.lat, lng: coords.lng });
        continue;
      }
    }
    updated.push(stop);
  }
  return updated;
};

/**
 * Calculate simple Haversine distance between two coordinates
 */
const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

/**
 * Groups raw orders into unique stops.
 * Delivery: Groups by Address + City.
 * Will Call: Groups by Customer Name (handling empty addresses).
 */
export const groupOrdersIntoStops = (orders: any[]): Stop[] => {
  const stopMap = new Map<string, Stop>();

  orders.forEach(order => {
    const isWillCall = order.RouteID.toLowerCase().includes('pickup') || 
                       order.RouteName.toLowerCase().includes('will call') ||
                       order.ShipMethod.toLowerCase().includes('will call');

    let key = '';
    
    // Grouping Logic
    if (isWillCall && !order.Address) {
      // Group Will Call items by Customer since address is missing
      key = `WC-${order.Customer.toLowerCase()}`;
      
      // Inject placeholder data for display
      order.Address = "Will Call / Pickup";
      order.City = "Warehouse";
    } else {
      // Standard Delivery Grouping
      key = `${order.Address.toLowerCase()}-${order.City.toLowerCase()}`;
    }

    if (stopMap.has(key)) {
      const existing = stopMap.get(key)!;
      existing.totalWeight += order.Weight;
      existing.totalPieces += order.Pieces;
      const val = parseFloat(order.Total.replace(/[$,]/g, '')) || 0;
      existing.totalValue += val;
      existing.orders.push(order);
    } else {
      const val = parseFloat(order.Total.replace(/[$,]/g, '')) || 0;
      stopMap.set(key, {
        id: generateId(),
        address: order.Address,
        city: order.City,
        state: order.State,
        zip: order.Zip,
        customerName: order.Customer,
        totalWeight: order.Weight,
        totalPieces: order.Pieces,
        totalValue: val,
        orders: [order],
        routeId: order.RouteID,
      });
    }
  });

  return Array.from(stopMap.values());
};

/**
 * Geocodes stops using Gemini AI for accurate placement.
 * Will Call stops are automatically assigned Warehouse location to skip API calls.
 */
export const enrichWithCoordinates = async (stops: Stop[]): Promise<Stop[]> => {
  // Separate Will Call stops from Delivery stops
  const deliveryStops = stops.filter(s => {
    const isWC = s.routeId.toLowerCase().includes('pickup') || 
                 s.orders.some(o => o.RouteName.toLowerCase().includes('will call'));
    return !isWC;
  });

  // Geocode unique delivery stops using progressive address normalization
  const coordsMap = new Map<string, { lat: number; lng: number }>();
  for (const stop of deliveryStops) {
    const fullAddr = `${stop.address}, ${stop.city}, ${stop.state} ${stop.zip}`;
    if (!coordsMap.has(fullAddr)) {
      const coords = await geocodeStopLocation(stop);
      if (coords) {
        coordsMap.set(fullAddr, coords);
      }
    }
  }

  return stops.map((stop) => {
    const isWillCall = stop.routeId.toLowerCase().includes('pickup') || 
                       stop.orders.some(o => o.RouteName.toLowerCase().includes('will call'));

    if (isWillCall) {
        // Will Call: Assign Warehouse location immediately
        return {
            ...stop,
            lat: WAREHOUSE_LOCATION.lat,
            lng: WAREHOUSE_LOCATION.lng
        };
    }

    // Delivery: Look up geocoded result
    const fullAddr = `${stop.address}, ${stop.city}, ${stop.state} ${stop.zip}`;
    const coords = coordsMap.get(fullAddr);

    const fallbackLat = WAREHOUSE_LOCATION.lat + (Math.random() - 0.5) * 0.002;
    const fallbackLng = WAREHOUSE_LOCATION.lng + (Math.random() - 0.5) * 0.002;

    return {
      ...stop,
      lat: coords?.lat || fallbackLat,
      lng: coords?.lng || fallbackLng,
    };
  });
};

/**
 * Optimizes a set of stops using Nearest Neighbor algorithm (TSP Heuristic)
 */
export const optimizeRoute = (stops: Stop[], startLocation: { lat: number; lng: number }): Stop[] => {
  if (stops.length === 0) return [];

  const unvisited = [...stops];
  const optimized: Stop[] = [];
  let currentLat = startLocation.lat;
  let currentLng = startLocation.lng;

  while (unvisited.length > 0) {
    let nearestIdx = 0;
    let minDistance = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const stop = unvisited[i];
      if (stop.lat && stop.lng) {
        const dist = getDistance(currentLat, currentLng, stop.lat, stop.lng);
        if (dist < minDistance) {
          minDistance = dist;
          nearestIdx = i;
        }
      }
    }

    const nextStop = unvisited.splice(nearestIdx, 1)[0];
    optimized.push({ ...nextStop, optimizedIndex: optimized.length + 1 });
    
    if (nextStop.lat && nextStop.lng) {
      currentLat = nextStop.lat;
      currentLng = nextStop.lng;
    }
  }

  return optimized;
};
