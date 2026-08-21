import { SavedRouteHeader, SavedRouteRecord, RouteGroup } from '../types';

const API_BASE_URL = '/api/routes';

export interface SaveRouteParams {
  planName: string;
  routeDate: string;
  status?: string;
  totalRoutes: number;
  totalStops: number;
  totalWeight: number;
  totalValue: number;
  rawFilename?: string;
  routeData: RouteGroup[];
  aiIntelligence?: string;
}

export async function fetchSavedRoutes(filters?: {
  search?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
}): Promise<SavedRouteHeader[]> {
  const params = new URLSearchParams();
  if (filters?.search) params.append('search', filters.search);
  if (filters?.status) params.append('status', filters.status);
  if (filters?.startDate) params.append('startDate', filters.startDate);
  if (filters?.endDate) params.append('endDate', filters.endDate);

  const queryString = params.toString() ? `?${params.toString()}` : '';
  const response = await fetch(`${API_BASE_URL}${queryString}`);
  if (!response.ok) {
    throw new Error('Failed to fetch saved route plans');
  }
  return response.json();
}

export async function fetchRoutePlanById(id: number): Promise<SavedRouteRecord> {
  const response = await fetch(`${API_BASE_URL}/${id}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch route plan #${id}`);
  }
  return response.json();
}

export async function saveRoutePlan(payload: SaveRouteParams): Promise<{ id: number; message: string }> {
  const response = await fetch(API_BASE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to save route plan');
  }
  return response.json();
}

export async function updateRoutePlan(
  id: number,
  payload: Partial<SaveRouteParams>
): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to update route plan');
  }
  return response.json();
}

export async function deleteRoutePlan(id: number): Promise<{ message: string }> {
  const response = await fetch(`${API_BASE_URL}/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to delete route plan');
  }
  return response.json();
}
