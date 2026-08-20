
import { Stop } from '../types';
import { WAREHOUSE_LOCATION } from '../constants';

/**
 * Fetches the actual driving route geometry from OSRM.
 * Returns an array of [lat, lng] points representing the path following streets.
 */
export const getRoutePolyline = async (stops: Stop[]): Promise<[number, number][] | null> => {
  // Construct coordinates string: Warehouse -> Stop 1 -> ... -> Stop N -> Warehouse
  // OSRM expects: lon,lat
  const waypoints = [
    [WAREHOUSE_LOCATION.lng, WAREHOUSE_LOCATION.lat],
    ...stops.map(s => [s.lng!, s.lat!]),
    [WAREHOUSE_LOCATION.lng, WAREHOUSE_LOCATION.lat]
  ];

  // OSRM URL formatting
  const coordString = waypoints.map(pt => `${pt[0]},${pt[1]}`).join(';');
  
  // Using the public OSRM demo server. 
  // In a real production app with high volume, you would host your own OSRM instance or use Google Maps Directions API.
  const url = `https://router.project-osrm.org/route/v1/driving/${coordString}?overview=full&geometries=geojson`;

  try {
    const response = await fetch(url);
    const data = await response.json();
    
    if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
      return null;
    }

    // OSRM returns GeoJSON [lon, lat], Leaflet needs [lat, lon]
    const coords = data.routes[0].geometry.coordinates.map((c: number[]) => [c[1], c[0]] as [number, number]);
    return coords;
  } catch (err) {
    console.warn("OSRM routing failed", err);
    return null;
  }
};
