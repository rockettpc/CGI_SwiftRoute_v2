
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
