
import { RawOrder } from '../types';

/**
 * Custom parser for the specific CRM export format provided.
 * The format has a leading comma on many lines and fixed-width like spacing.
 */
export const parseCRMExport = (csvContent: string): RawOrder[] => {
  const lines = csvContent.split('\n');
  if (lines.length < 2) return [];

  // Finding headers
  const headerIndex = lines.findIndex(l => l.includes('Sel,Sort,Ship Date,Route ID'));
  if (headerIndex === -1) return [];

  const headers = lines[headerIndex].split(',').map(h => h.trim());
  const dataLines = lines.slice(headerIndex + 1);

  const orders: RawOrder[] = [];

  dataLines.forEach(line => {
    if (!line.trim()) return;
    
    // The format often has a leading comma, then fields.
    // Basic CSV splitting isn't enough because of $1,316.34 (commas in quotes)
    const parts: string[] = [];
    let currentPart = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        parts.push(currentPart.trim());
        currentPart = '';
      } else {
        currentPart += char;
      }
    }
    parts.push(currentPart.trim());

    // Basic mapping based on column indices from the provided sample
    const getVal = (idx: number) => parts[idx] || '';

    const order: RawOrder = {
      ShipDate: getVal(2),
      RouteID: getVal(3).trim() || 'UNASSIGNED',
      RouteName: getVal(4).trim() || 'Unassigned Route',
      OrderID: getVal(18),
      Customer: getVal(8),
      Total: getVal(10),
      Address: getVal(11),
      City: getVal(12),
      State: getVal(13),
      Zip: getVal(14),
      Weight: parseFloat(getVal(19)) || 0,
      Pieces: parseInt(getVal(20)) || 0,
      ShipMethod: getVal(27)
    };

    // Check if this is a Will Call / Pickup order
    const isWillCall = order.RouteID.toLowerCase().includes('pickup') || 
                       order.RouteName.toLowerCase().includes('will call') ||
                       order.ShipMethod.toLowerCase().includes('will call');

    // Filter out rows that don't have a customer.
    // If it's NOT Will Call, we also require an Address.
    // If it IS Will Call, we allow empty address.
    if (order.Customer && (order.Address || isWillCall)) {
      orders.push(order);
    }
  });

  return orders;
};
