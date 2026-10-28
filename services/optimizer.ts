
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

/**
 * Geocode a single address using Nominatim (OpenStreetMap)
 */
const geocodeAddress = async (address: string): Promise<{lat: number, lng: number} | null> => {
  try {
    const url = new URL(NOMINATIM_URL);
    url.searchParams.append('q', address);
    url.searchParams.append('format', 'json');
    url.searchParams.append('limit', '1');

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

  // Create full address strings only for delivery stops
  const addressList = deliveryStops.map(s => `${s.address}, ${s.city}, ${s.state} ${s.zip}`);
  
  // Call Nominatim API for each delivery address with a delay to respect rate limits (1 req/sec)
  let coordsMap = new Map<string, { lat: number; lng: number }>();
  for (const address of Array.from(new Set(addressList))) {
    const coords = await geocodeAddress(address);
    if (coords) {
      coordsMap.set(address, coords);
    }
    // Delay 1000ms to respect OpenStreetMap Nominatim rate limits
    await new Promise(resolve => setTimeout(resolve, 1000));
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
