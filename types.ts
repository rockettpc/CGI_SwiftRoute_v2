
export interface RawOrder {
  ShipDate: string;
  RouteID: string;
  RouteName: string;
  Customer: string;
  Address: string;
  City: string;
  State: string;
  Zip: string;
  Weight: number;
  Pieces: number;
  Total: string;
  OrderID: string;
  ShipMethod: string;
}

export interface Stop {
  id: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  customerName: string;
  totalWeight: number;
  totalPieces: number;
  totalValue: number;
  orders: RawOrder[];
  lat?: number;
  lng?: number;
  routeId: string;
  optimizedIndex?: number;
}

export interface RouteGroup {
  routeId: string;
  routeName: string;
  stops: Stop[];
  totalWeight: number;
  totalPieces: number;
  totalValue: number;
  optimizedOrder: Stop[];
  isWillCall: boolean;
}

export interface OptimizationMetrics {
  totalRoutes: number;
  totalStops: number;
  totalWeight: number;
  totalValue: number;
}

export type RoutePlanStatus = 'draft' | 'active' | 'completed' | 'archived';

export interface SavedRouteHeader {
  id: number;
  plan_name: string;
  route_date: string;
  status: RoutePlanStatus;
  total_routes: number;
  total_stops: number;
  total_weight: number;
  total_value: number;
  raw_filename?: string | null;
  ai_intelligence?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedRouteRecord extends SavedRouteHeader {
  route_data: RouteGroup[];
}

