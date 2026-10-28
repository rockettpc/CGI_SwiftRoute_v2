
import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, Circle } from 'react-leaflet';
import L from 'leaflet';
import { RouteGroup } from '../types';
import { WAREHOUSE_LOCATION, ROUTE_COLORS } from '../constants';
import { getRoutePolyline } from '../services/routingService';

// -- CUSTOM ICONS GENERATOR --
// We use L.divIcon with an SVG string styled with standard CSS drop-shadow to prevent SVG filter artifacting.
const createMarkerIcon = (color: string) => {
  const svg = `
  <svg width="30" height="42" viewBox="0 0 384 512" style="filter: drop-shadow(0 3px 5px rgba(0,0,0,0.35)); display: block;" xmlns="http://www.w3.org/2000/svg">
    <path fill="${color}" stroke="#ffffff" stroke-width="16" d="M172.268 501.67C26.97 291.031 0 269.413 0 192 0 85.961 85.961 0 192 0s192 85.961 192 192c0 77.413-26.97 99.031-172.268 309.67-9.535 13.774-29.93 13.773-39.464 0z"></path>
    <circle cx="192" cy="192" r="60" fill="#ffffff" />
  </svg>`;

  return L.divIcon({
    className: 'custom-map-pin',
    html: svg,
    iconSize: [30, 42],
    iconAnchor: [15, 42],
    popupAnchor: [0, -42],
  });
};

// Distinct Icon for Warehouse
const WarehouseIcon = createMarkerIcon('#0f172a'); // Slate-900

interface RouteMapProps {
  routes: RouteGroup[];
  selectedRouteId: string | null;
}

const MapResizer: React.FC = () => {
  const map = useMap();

  useEffect(() => {
    // Initial size invalidation
    map.invalidateSize();

    // Staggered size invalidations to ensure proper tile loading across layout renders
    const timers = [
      setTimeout(() => map.invalidateSize(), 100),
      setTimeout(() => map.invalidateSize(), 300),
      setTimeout(() => map.invalidateSize(), 600),
      setTimeout(() => map.invalidateSize(), 1200)
    ];

    const container = map.getContainer();
    let resizeObserver: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(container);
    }

    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      timers.forEach(t => clearTimeout(t));
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [map]);

  return null;
};

const getRoutePathKey = (route: RouteGroup): string =>
  `${route.routeId}::${route.optimizedOrder.map(s => `${s.id}:${s.lat?.toFixed(5)},${s.lng?.toFixed(5)}`).join('|')}`;

const MapUpdater: React.FC<{ routes: RouteGroup[]; selectedRouteId: string | null }> = ({ routes, selectedRouteId }) => {
  const map = useMap();
  const boundsSignature = routes
    .flatMap(r => r.optimizedOrder)
    .filter(s => typeof s.lat === 'number' && typeof s.lng === 'number')
    .map(s => `${s.lat!.toFixed(5)},${s.lng!.toFixed(5)}`)
    .sort()
    .join('|');

  useEffect(() => {
    if (routes.length > 0) {
      const allPoints = routes
        .flatMap(r => r.optimizedOrder)
        .filter(s => typeof s.lat === 'number' && typeof s.lng === 'number')
        .map(s => [s.lat!, s.lng!] as [number, number]);
      if (allPoints.length > 0) {
        const bounds = L.latLngBounds(allPoints);
        bounds.extend([WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]);
        map.fitBounds(bounds, { padding: [50, 50] });
      }
    }
  }, [selectedRouteId, boundsSignature, map]);
  return null;
};

const RouteMap: React.FC<RouteMapProps> = ({ routes, selectedRouteId }) => {
  const [detailedPaths, setDetailedPaths] = useState<Record<string, [number, number][]>>({});
  
  const displayedRoutes = selectedRouteId 
    ? routes.filter(r => r.routeId === selectedRouteId)
    : routes;

  const selectedRoute = selectedRouteId && displayedRoutes.length === 1 ? displayedRoutes[0] : null;
  const selectedPathKey = selectedRoute && !selectedRoute.isWillCall ? getRoutePathKey(selectedRoute) : null;

  // Effect to fetch street-level geometry when a single route is selected or its stop sequence changes
  useEffect(() => {
    let isCancelled = false;
    const fetchGeometry = async () => {
      if (selectedRoute && selectedPathKey && !selectedRoute.isWillCall) {
        if (detailedPaths[selectedPathKey]) return;

        const polyline = await getRoutePolyline(selectedRoute.optimizedOrder);
        if (!isCancelled && polyline) {
          setDetailedPaths(prev => ({
            ...prev,
            [selectedPathKey]: polyline
          }));
        }
      }
    };

    fetchGeometry();
    return () => {
      isCancelled = true;
    };
  }, [selectedRoute, selectedPathKey, detailedPaths]);

  return (
    <div className="h-full w-full rounded-xl overflow-hidden shadow-lg border border-slate-200 bg-slate-100 relative group">
      <MapContainer 
        center={[WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]} 
        zoom={10} 
        scrollWheelZoom={true}
        className="h-full w-full"
        style={{ height: '100%', width: '100%' }}
      >
        <MapResizer />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        
        {/* 100 Mile Radius Boundary */}
        <Circle
          center={[WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]}
          radius={160934} // 100 miles in meters
          pathOptions={{
            color: '#ef4444', // Red-500
            fillColor: 'transparent',
            dashArray: '10, 15',
            weight: 2,
            opacity: 0.4
          }}
        >
           <Popup className="font-bold text-xs text-red-600">100 Mile Radius Limit</Popup>
        </Circle>
        
        <Marker position={[WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng]} icon={WarehouseIcon} zIndexOffset={1000}>
          <Popup>
            <div className="font-bold text-sm">Main Warehouse</div>
            <div className="text-xs text-slate-500">{WAREHOUSE_LOCATION.address}</div>
            <div className="text-[10px] text-slate-400 mt-1 italic">Start & End Point</div>
          </Popup>
        </Marker>

        {displayedRoutes.map((route) => {
          // Find the consistent color based on the original route list index
          // This ensures the color stays the same even when filtering/selecting
          const originalIndex = routes.findIndex(r => r.routeId === route.routeId);
          const color = ROUTE_COLORS[originalIndex % ROUTE_COLORS.length];
          const isWillCall = route.isWillCall;
          const markerIcon = createMarkerIcon(isWillCall ? '#d97706' : color); // Amber for Will Call, specific color for Routes

          const pathKey = !isWillCall ? getRoutePathKey(route) : '';
          const hasDetailedPath = !isWillCall && !!detailedPaths[pathKey];
          let path: [number, number][] = [];
          
          if (!isWillCall) {
              if (hasDetailedPath) {
                  path = detailedPaths[pathKey];
              } else {
                  path = [
                    [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng] as [number, number],
                    ...route.optimizedOrder.map(s => [s.lat!, s.lng!] as [number, number]),
                    [WAREHOUSE_LOCATION.lat, WAREHOUSE_LOCATION.lng] as [number, number]
                  ];
              }
          }

          return (
            <React.Fragment key={route.routeId}>
              {!isWillCall && (
                  <Polyline 
                    positions={path} 
                    color={color} 
                    weight={hasDetailedPath ? 5 : 3} 
                    opacity={hasDetailedPath ? 0.8 : 0.6}
                    dashArray={hasDetailedPath ? undefined : '5, 10'} 
                  />
              )}
              
              {route.optimizedOrder.map((stop) => (
                <Marker 
                  key={stop.id} 
                  position={[stop.lat!, stop.lng!]}
                  icon={markerIcon}
                >
                  <Popup>
                    <div className="p-2 min-w-[180px]">
                      {/* New Header showing Route Info */}
                      <div 
                        className="text-[10px] font-bold uppercase tracking-wider mb-2 pb-1 border-b border-slate-100 flex justify-between" 
                        style={{ color: isWillCall ? '#d97706' : color }}
                      >
                         <span>{route.routeName}</span>
                         <span>{route.routeId}</span>
                      </div>

                      <div className={`font-bold ${isWillCall ? 'text-amber-600' : 'text-blue-600'}`}>
                        {isWillCall ? 'Customer Location' : `Stop #${stop.optimizedIndex}`}
                      </div>
                      <div className="text-sm font-bold text-slate-800">{stop.customerName}</div>
                      <div className="text-xs text-slate-500 mb-2">{stop.address}, {stop.city}</div>
                      
                      <div className="bg-slate-50 p-1.5 rounded border border-slate-100 mt-1">
                        <div className="text-[10px] grid grid-cols-2 gap-x-2 gap-y-1">
                          <span className="text-slate-400">Weight:</span> <span className="font-bold text-slate-700">{stop.totalWeight} lbs</span>
                          <span className="text-slate-400">Pieces:</span> <span className="font-bold text-slate-700">{stop.totalPieces}</span>
                          <span className="text-slate-400">Value:</span> <span className="font-bold text-slate-700">${stop.totalValue.toFixed(2)}</span>
                        </div>
                      </div>

                      {isWillCall && (
                          <div className="mt-2 text-[10px] bg-amber-50 text-amber-700 p-1 rounded text-center border border-amber-100 font-medium">
                             Pickup at Warehouse
                          </div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              ))}
            </React.Fragment>
          );
        })}
        <MapUpdater routes={displayedRoutes} selectedRouteId={selectedRouteId} />
      </MapContainer>
      
      {/* Legend / Info */}
      <div className="absolute bottom-4 left-4 z-[500] bg-white/90 backdrop-blur px-3 py-2 rounded-lg border border-slate-200 shadow-sm text-[10px] text-slate-500 flex flex-col gap-1">
         {selectedRouteId ? (
           <span className="flex items-center gap-2">
             <span className={`w-2 h-2 rounded-full ${displayedRoutes[0]?.isWillCall ? 'bg-amber-500' : 'bg-green-500'} animate-pulse`}></span>
             {displayedRoutes[0]?.isWillCall ? 'Viewing Pickup Locations' : 'Viewing Selected Route'}
           </span>
         ) : (
           <>
             <span className="font-bold text-slate-700 mb-0.5">Legend</span>
             {routes.length > 0 && routes.slice(0, 5).map(r => {
                 const idx = routes.indexOf(r);
                 const c = r.isWillCall ? '#d97706' : ROUTE_COLORS[idx % ROUTE_COLORS.length];
                 return (
                    <span key={r.routeId} className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c }}></span>
                        <span className="truncate max-w-[100px]">{r.routeName}</span>
                    </span>
                 );
             })}
             {routes.length > 5 && <span className="text-slate-400 italic">+ {routes.length - 5} more routes</span>}
           </>
         )}
      </div>
    </div>
  );
};

export default RouteMap;
