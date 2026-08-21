
import React, { useState, useEffect, useCallback } from 'react';
import { 
  FileUp, 
  Map as MapIcon, 
  Truck, 
  Package, 
  DollarSign, 
  ChevronRight, 
  LayoutDashboard,
  BrainCircuit,
  Settings,
  X,
  UserCheck,
  GripVertical,
  Share2,
  Copy,
  Mail,
  MessageSquare,
  Store,
  Download,
  FileText,
  ArrowRightLeft,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Save,
  Database,
  History
} from 'lucide-react';
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { parseCRMExport } from './services/csvParser';
import { groupOrdersIntoStops, enrichWithCoordinates, optimizeRoute } from './services/optimizer';
import { getRouteIntelligence } from './services/geminiService';
import { RouteGroup, OptimizationMetrics, Stop, SavedRouteHeader, SavedRouteRecord } from './types';
import { WAREHOUSE_LOCATION } from './constants';
import RouteMap from './components/RouteMap';
import { SaveRouteModal } from './components/SaveRouteModal';
import { SavedRoutesHistory } from './components/SavedRoutesHistory';

const App: React.FC = () => {
  const [routes, setRoutes] = useState<RouteGroup[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<OptimizationMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<'idle' | 'parsing' | 'geocoding' | 'optimizing'>('idle');
  const [intelligence, setIntelligence] = useState<string>("");
  const [showIntelligence, setShowIntelligence] = useState(false);

  // Persistence & History State
  const [mainTab, setMainTab] = useState<'optimizer' | 'history'>('optimizer');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [activePlanMeta, setActivePlanMeta] = useState<{
    id?: number;
    name?: string;
    date?: string;
    status?: string;
  } | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string>('');

  
  // Tabs State
  const [viewMode, setViewMode] = useState<'delivery' | 'willcall'>('delivery');

  // State for drag-and-drop
  const [draggedItem, setDraggedItem] = useState<{ routeId: string; index: number } | null>(null);
  const [dragOverRouteId, setDragOverRouteId] = useState<string | null>(null);

  // State for Sharing/Dispatching
  const [showShareModal, setShowShareModal] = useState(false);
  const [dispatchText, setDispatchText] = useState("");
  const [masterMapLink, setMasterMapLink] = useState("");

  const processFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setLoadingStep('parsing');
    
    // Small delay to allow UI to render the parsing step
    await new Promise(resolve => setTimeout(resolve, 600));

    const text = await file.text();
    const rawOrders = parseCRMExport(text);
    const validOrders = rawOrders.filter(o => o.Customer);
    const stops = groupOrdersIntoStops(validOrders);
    
    setLoadingStep('geocoding');
    // Delay to visualize transition
    await new Promise(resolve => setTimeout(resolve, 400));
    
    const stopsWithCoords = await enrichWithCoordinates(stops);

    setLoadingStep('optimizing');
    await new Promise(resolve => setTimeout(resolve, 800));

    const routeIds = Array.from(new Set(stopsWithCoords.map(s => s.routeId)));
    const groupedRoutes: RouteGroup[] = routeIds.map(id => {
      const routeStops = stopsWithCoords.filter(s => s.routeId === id);
      
      const isWillCall = id.toLowerCase().includes('call') || 
                         id.toLowerCase().includes('pickup') ||
                         routeStops.some(s => s.orders.some(o => o.ShipMethod.toLowerCase().includes('will call'))) ||
                         routeStops.some(s => s.orders.some(o => o.RouteName.toLowerCase().includes('will call')));

      let optimized: Stop[];
      if (isWillCall) {
        optimized = routeStops.map((s, i) => ({
          ...s,
          optimizedIndex: 0 
        }));
      } else {
        optimized = optimizeRoute(routeStops, WAREHOUSE_LOCATION);
      }
      
      return {
        routeId: id,
        routeName: isWillCall ? "Will Call / Pickup" : (routeStops[0]?.orders[0]?.RouteName || id),
        stops: routeStops,
        totalWeight: routeStops.reduce((sum, s) => sum + s.totalWeight, 0),
        totalPieces: routeStops.reduce((sum, s) => sum + s.totalPieces, 0),
        totalValue: routeStops.reduce((sum, s) => sum + s.totalValue, 0),
        optimizedOrder: optimized,
        isWillCall: isWillCall
      };
    });

    setRoutes(groupedRoutes);
    updateMetrics(groupedRoutes, stops.length);
    
    // Final small delay before clearing overlay
    await new Promise(resolve => setTimeout(resolve, 500));
    setIsLoading(false);
    setLoadingStep('idle');
  };

  const updateMetrics = (currentRoutes: RouteGroup[], totalStops: number) => {
    const deliveryRoutes = currentRoutes.filter(r => !r.isWillCall);
    setMetrics({
      totalRoutes: deliveryRoutes.length,
      totalStops: totalStops,
      totalWeight: currentRoutes.reduce((sum, r) => sum + r.totalWeight, 0),
      totalValue: currentRoutes.reduce((sum, r) => sum + r.totalValue, 0),
    });
  };

  const fetchIntelligence = async () => {
    if (routes.length === 0) return;
    setIsLoading(true);
    setLoadingStep('optimizing'); // Reuse optimizing step for Intel
    const deliveryRoutes = routes.filter(r => !r.isWillCall);
    const summary = await getRouteIntelligence(deliveryRoutes);
    setIntelligence(summary);
    setShowIntelligence(true);
    setIsLoading(false);
    setLoadingStep('idle');
  };

  const handleReopenRoutePlan = (record: SavedRouteRecord) => {
    setRoutes(record.route_data);
    const totalStops = record.route_data.reduce((acc, r) => acc + r.stops.length, 0);
    updateMetrics(record.route_data, totalStops);
    if (record.ai_intelligence) {
      setIntelligence(record.ai_intelligence);
      setShowIntelligence(true);
    }
    setActivePlanMeta({
      id: record.id,
      name: record.plan_name,
      date: record.route_date,
      status: record.status
    });
    setMainTab('optimizer');
  };

  const handleEditRoutePlanModal = (header: SavedRouteHeader) => {
    setActivePlanMeta({
      id: header.id,
      name: header.plan_name,
      date: header.route_date,
      status: header.status
    });
    setShowSaveModal(true);
  };


  // ... [Keep existing handleExportReport, Drag/Drop handlers, Share handlers unchanged] ...
  const handleExportReport = () => {
    if (routes.length === 0) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const margin = 14;
    
    // --- Colors ---
    const primaryColor = [30, 58, 138]; // Blue 900
    const slateColor = [100, 116, 139]; // Slate 500
    
    // --- Helper: Draw Stats Card ---
    const drawCard = (x: number, y: number, w: number, h: number, title: string, value: string, icon: string) => {
      doc.setFillColor(248, 250, 252); // Slate 50
      doc.setDrawColor(226, 232, 240); // Slate 200
      doc.roundedRect(x, y, w, h, 3, 3, 'FD');
      
      doc.setFontSize(8);
      doc.setTextColor(slateColor[0], slateColor[1], slateColor[2]);
      doc.text(title.toUpperCase(), x + 4, y + 8);
      
      doc.setFontSize(14);
      doc.setTextColor(15, 23, 42); // Slate 900
      doc.setFont("helvetica", "bold");
      doc.text(value, x + 4, y + 18);
      doc.setFont("helvetica", "normal");
    };

    // --- Helper: Draw Bar Chart ---
    const drawBarChart = (title: string, data: {label: string, value: number}[], x: number, y: number, w: number, h: number, barColor: [number, number, number]) => {
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.setFont("helvetica", "bold");
      doc.text(title, x, y - 4);
      
      // Draw Axis Lines
      doc.setDrawColor(203, 213, 225);
      doc.line(x, y + h, x + w, y + h); // X axis
      doc.line(x, y, x, y + h); // Y axis

      if (data.length === 0) return;

      const maxValue = Math.max(...data.map(d => d.value)) * 1.1; // 10% headroom
      const barWidth = (w / data.length) * 0.6;
      const gap = (w / data.length) * 0.4;
      
      doc.setFontSize(7);
      doc.setFont("helvetica", "normal");

      data.forEach((d, i) => {
        const barHeight = (d.value / maxValue) * h;
        const bx = x + (i * (barWidth + gap)) + (gap / 2);
        const by = y + h - barHeight;
        
        doc.setFillColor(barColor[0], barColor[1], barColor[2]);
        doc.rect(bx, by, barWidth, barHeight, 'F');
        
        // Label
        const label = d.label.length > 6 ? d.label.substring(0, 6) : d.label;
        doc.setTextColor(100, 116, 139);
        doc.text(label, bx + (barWidth/2), y + h + 4, { align: 'center' });
        
        // Value on top
        doc.setTextColor(30, 41, 59);
        const valStr = d.value > 1000 ? (d.value/1000).toFixed(1) + 'k' : Math.round(d.value).toString();
        doc.text(valStr, bx + (barWidth/2), by - 2, { align: 'center' });
      });
    };

    // ================= PAGE 1: EXECUTIVE DASHBOARD =================
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.rect(0, 0, pageWidth, 24, 'F');
    doc.setFontSize(18);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.text("SWIFTROUTE LOGISTICS REPORT", margin, 16);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - margin, 16, { align: 'right' });

    const cardWidth = (pageWidth - (margin * 2) - 15) / 4;
    const cardY = 35;
    
    drawCard(margin, cardY, cardWidth, 24, "Total Routes", metrics?.totalRoutes.toString() || "0", "");
    drawCard(margin + cardWidth + 5, cardY, cardWidth, 24, "Total Stops", metrics?.totalStops.toString() || "0", "");
    drawCard(margin + (cardWidth * 2) + 10, cardY, cardWidth, 24, "Total Weight", Math.round(metrics?.totalWeight || 0).toLocaleString() + " lbs", "");
    drawCard(margin + (cardWidth * 3) + 15, cardY, cardWidth, 24, "Total Value", "$" + Math.round((metrics?.totalValue || 0)).toLocaleString(), "");

    const chartHeight = 60;
    const chartWidth = pageWidth - (margin * 2);
    const chartY1 = cardY + 40;
    const chartY2 = chartY1 + chartHeight + 25;

    const chartDataWeight = routes.map(r => ({ label: r.routeId, value: r.totalWeight }));
    const chartDataValue = routes.map(r => ({ label: r.routeId, value: r.totalValue }));

    drawBarChart("Route Load Balance (lbs)", chartDataWeight, margin, chartY1, chartWidth, chartHeight, [37, 99, 235]); 
    drawBarChart("Cargo Value Distribution ($)", chartDataValue, margin, chartY2, chartWidth, chartHeight, [5, 150, 105]); 

    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text("SwiftRoute Delivery Systems - Internal Use Only", margin, pageHeight - 10);

    // ================= PAGE 2+: MANIFESTS =================
    const sortedRoutes = [...routes].sort((a, b) => {
        if (a.isWillCall === b.isWillCall) return a.routeId.localeCompare(b.routeId);
        return a.isWillCall ? 1 : -1;
    });

    sortedRoutes.forEach((route, index) => {
      doc.addPage();
      doc.setFillColor(241, 245, 249);
      doc.rect(0, 0, pageWidth, 35, 'F');

      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      const title = route.isWillCall ? `WILL CALL MANIFEST - ${route.routeName}` : `DELIVERY MANIFEST - ROUTE ${route.routeId}`;
      doc.text(title, margin, 15);
      
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.setFont("helvetica", "normal");
      doc.text(route.isWillCall ? "Customer Pickup List" : `${route.routeName}  |  ${route.stops.length} Stops`, margin, 22);

      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.text(`Weight: ${Math.round(route.totalWeight).toLocaleString()} lbs`, pageWidth - margin, 15, { align: 'right' });
      doc.text(`Value: $${Math.round(route.totalValue).toLocaleString()}`, pageWidth - margin, 22, { align: 'right' });

      const tableBody = [];
      route.optimizedOrder.forEach(stop => {
        stop.orders.forEach(order => {
           tableBody.push([
             route.isWillCall ? "Pick" : stop.optimizedIndex,
             stop.customerName,
             stop.city,
             order.OrderID,
             order.Pieces,
             order.Weight + " lbs"
           ]);
        });
      });

      autoTable(doc, {
        head: [['Seq', 'Customer', 'City', 'Order #', 'Pcs', 'Weight']],
        body: tableBody,
        startY: 40,
        theme: 'striped',
        headStyles: {
            fillColor: route.isWillCall ? [217, 119, 6] : [30, 58, 138], 
            fontSize: 9,
            fontStyle: 'bold'
        },
        bodyStyles: { fontSize: 9, textColor: 50 },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { top: 40, left: margin, right: margin }
      });
      
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Page ${pageCount}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
    });

    doc.save(`SwiftRoute_Report_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleDragStart = (e: React.DragEvent, index: number, routeId: string) => {
    setDraggedItem({ routeId, index });
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleStopListDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (!draggedItem || !selectedRouteId) return;

    if (draggedItem.routeId !== selectedRouteId) return;
    if (draggedItem.index === dropIndex) return;

    const updatedRoutes = [...routes];
    const routeIndex = updatedRoutes.findIndex(r => r.routeId === selectedRouteId);
    if (routeIndex === -1) return;

    const routeToUpdate = updatedRoutes[routeIndex];
    const newOptimizedOrder = [...routeToUpdate.optimizedOrder];

    const [movedStop] = newOptimizedOrder.splice(draggedItem.index, 1);
    newOptimizedOrder.splice(dropIndex, 0, movedStop);

    const reindexedStops = newOptimizedOrder.map((stop, idx) => ({
      ...stop,
      optimizedIndex: routeToUpdate.isWillCall ? 0 : idx + 1
    }));

    updatedRoutes[routeIndex] = {
      ...routeToUpdate,
      optimizedOrder: reindexedStops
    };

    setRoutes(updatedRoutes);
    setDraggedItem(null);
  };

  const handleRouteDragEnter = (routeId: string) => {
    setDragOverRouteId(routeId);
  };

  const handleRouteDrop = (e: React.DragEvent, targetRouteId: string) => {
    e.preventDefault();
    setDragOverRouteId(null);

    if (!draggedItem) return;
    if (draggedItem.routeId === targetRouteId) return;

    const updatedRoutes = [...routes];
    const sourceRouteIndex = updatedRoutes.findIndex(r => r.routeId === draggedItem.routeId);
    const targetRouteIndex = updatedRoutes.findIndex(r => r.routeId === targetRouteId);

    if (sourceRouteIndex === -1 || targetRouteIndex === -1) return;

    const sourceRoute = updatedRoutes[sourceRouteIndex];
    const targetRoute = updatedRoutes[targetRouteIndex];

    const sourceStops = [...sourceRoute.optimizedOrder];
    const [movedStop] = sourceStops.splice(draggedItem.index, 1);
    
    // Update source route
    const updatedSourceRoute = {
      ...sourceRoute,
      optimizedOrder: sourceStops.map((s, i) => ({ ...s, optimizedIndex: sourceRoute.isWillCall ? 0 : i + 1 })),
      stops: sourceRoute.stops.filter(s => s.id !== movedStop.id),
      totalWeight: sourceRoute.totalWeight - movedStop.totalWeight,
      totalPieces: sourceRoute.totalPieces - movedStop.totalPieces,
      totalValue: sourceRoute.totalValue - movedStop.totalValue
    };
    updatedRoutes[sourceRouteIndex] = updatedSourceRoute;

    // Update target route
    const updatedStop: Stop = {
      ...movedStop,
      routeId: targetRouteId,
      optimizedIndex: targetRoute.isWillCall ? 0 : targetRoute.optimizedOrder.length + 1
    };

    let newTargetOptimizedOrder: Stop[];
    if (targetRoute.isWillCall) {
        newTargetOptimizedOrder = [...targetRoute.optimizedOrder, updatedStop].map((s, i) => ({ ...s, optimizedIndex: 0 }));
    } else {
        const stopsToOptimize = [...targetRoute.optimizedOrder, updatedStop];
        newTargetOptimizedOrder = optimizeRoute(stopsToOptimize, WAREHOUSE_LOCATION);
    }

    updatedRoutes[targetRouteIndex] = {
      ...targetRoute,
      optimizedOrder: newTargetOptimizedOrder,
      stops: [...targetRoute.stops, updatedStop],
      totalWeight: targetRoute.totalWeight + updatedStop.totalWeight,
      totalPieces: targetRoute.totalPieces + updatedStop.totalPieces,
      totalValue: targetRoute.totalValue + updatedStop.totalValue
    };

    // Remove routes that have become empty
    const filteredRoutes = updatedRoutes.filter(r => r.stops.length > 0);

    // If the currently selected route was removed, deselect it
    if (selectedRouteId && !filteredRoutes.find(r => r.routeId === selectedRouteId)) {
        setSelectedRouteId(null);
    }

    setRoutes(filteredRoutes);
    updateMetrics(filteredRoutes, metrics?.totalStops || 0);
    setDraggedItem(null);
  };
  
  const handleReoptimize = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedRouteId) return;
    
    const updatedRoutes = [...routes];
    const routeIndex = updatedRoutes.findIndex(r => r.routeId === selectedRouteId);
    if (routeIndex === -1) return;
    
    const route = updatedRoutes[routeIndex];
    if (route.isWillCall) return;
    
    const optimized = optimizeRoute(route.optimizedOrder, WAREHOUSE_LOCATION);
    
    updatedRoutes[routeIndex] = {
        ...route,
        optimizedOrder: optimized
    };
    setRoutes(updatedRoutes);
  };

  const handleShareClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selectedRouteId) return;
    const route = routes.find(r => r.routeId === selectedRouteId);
    if (!route) return;

    let text = `🚛 *Route: ${route.routeName}*\n`;
    if (route.isWillCall) {
       text = `🏢 *WILL CALL MANIFEST*\n`;
    }
    text += `📦 Orders: ${route.stops.length} | Wt: ${route.totalWeight}lbs\n\n`;
    text += `PICKUP LOCATION: ${WAREHOUSE_LOCATION.address}\n\n`;

    route.optimizedOrder.forEach((stop, i) => {
      const stopAddr = `${stop.address}, ${stop.city}, ${stop.state || ''} ${stop.zip || ''}`;
      const encodedAddr = encodeURIComponent(stopAddr);
      const mapLink = `https://www.google.com/maps/search/?api=1&query=${encodedAddr}`;
      
      text += `${i + 1}. *${stop.customerName}*\n`;
      text += `   ${stop.address}, ${stop.city}\n`;
      text += `   📍 ${mapLink}\n\n`;
    });

    setDispatchText(text);

    if (!route.isWillCall && route.optimizedOrder.length <= 23) {
        const origin = encodeURIComponent(WAREHOUSE_LOCATION.address);
        const destination = encodeURIComponent(WAREHOUSE_LOCATION.address);
        const waypoints = route.optimizedOrder
            .map(s => encodeURIComponent(`${s.address}, ${s.city}, ${s.state || ''} ${s.zip || ''}`))
            .join('|');
        const masterLink = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&waypoints=${waypoints}`;
        setMasterMapLink(masterLink);
    } else {
        setMasterMapLink("");
    }
    setShowShareModal(true);
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(masterMapLink ? `${dispatchText}\n\n🗺️ FULL ROUTE MAP:\n${masterMapLink}` : dispatchText);
    alert("Route details copied to clipboard!");
  };

  const sendEmail = () => {
    const route = routes.find(r => r.routeId === selectedRouteId);
    const subject = encodeURIComponent(`Manifest: ${route?.routeName}`);
    const body = encodeURIComponent(masterMapLink ? `${dispatchText}\n\n🗺️ FULL ROUTE MAP:\n${masterMapLink}` : dispatchText);
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const sendSMS = () => {
    const body = encodeURIComponent(`Route: ${selectedRouteId}. Check email or app for details.`); 
    window.location.href = `sms:?body=${body}`;
  };

  const deliveryRoutes = routes.filter(r => !r.isWillCall);
  const willCallRoutes = routes.filter(r => r.isWillCall);
  const displayedRouteList = viewMode === 'delivery' ? deliveryRoutes : willCallRoutes;
  const selectedRoute = routes.find(r => r.routeId === selectedRouteId);

  const wcStats = {
    orders: willCallRoutes.reduce((sum, r) => sum + r.stops.length, 0),
    weight: willCallRoutes.reduce((sum, r) => sum + r.totalWeight, 0),
    value: willCallRoutes.reduce((sum, r) => sum + r.totalValue, 0)
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Navbar */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-50 shadow-sm">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg text-white shadow-md shadow-blue-200">
              <Truck size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">SwiftRoute Optimizer</h1>
              <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Fleet Management & Persistence</p>
            </div>
          </div>

          {/* Main Navigation Tabs */}
          <nav className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80">
            <button
              onClick={() => setMainTab('optimizer')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mainTab === 'optimizer'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Truck size={15} />
              Route Optimizer
            </button>
            <button
              onClick={() => setMainTab('history')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                mainTab === 'history'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database size={15} />
              Saved History
            </button>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-colors cursor-pointer text-sm font-semibold shadow-sm">
            <FileUp size={18} />
            Import CRM CSV
            <input type="file" accept=".csv" className="hidden" onChange={processFile} />
          </label>

          <button
            onClick={() => setShowSaveModal(true)}
            disabled={routes.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-all shadow-md shadow-indigo-200 disabled:opacity-50 text-sm font-semibold"
          >
            <Save size={18} />
            {activePlanMeta?.id ? 'Update Saved Plan' : 'Save Daily Route'}
          </button>

          <button 
            onClick={handleExportReport}
            disabled={routes.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors disabled:opacity-50 text-sm font-semibold"
          >
            <FileText size={18} />
            Export PDF Report
          </button>
          <button 
            onClick={fetchIntelligence}
            disabled={routes.length === 0 || isLoading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl hover:bg-blue-100 transition-colors disabled:opacity-50 text-sm font-semibold"
          >
            <BrainCircuit size={18} />
            Route Intel
          </button>
        </div>
      </header>

      {mainTab === 'history' ? (
        <main className="flex-1 p-6 overflow-y-auto max-w-7xl mx-auto w-full">
          <SavedRoutesHistory
            onReopenRoutePlan={handleReopenRoutePlan}
            onEditRoutePlanModal={handleEditRoutePlanModal}
          />
        </main>
      ) : (
        <main className="flex-1 p-6 grid grid-cols-12 gap-6 overflow-hidden max-h-[calc(100vh-80px)]">

        {/* Left Column: Stats & Fleet */}
        <div className="col-span-12 lg:col-span-3 flex flex-col gap-4 overflow-y-auto pr-2 custom-scrollbar">
          {/* Global Dashboard Cards */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-slate-500 mb-1"><MapIcon size={16} /></div>
              <div className="text-2xl font-bold">{metrics?.totalStops || 0}</div>
              <div className="text-xs text-slate-400 font-medium">Total Stops</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-blue-500 mb-1"><Truck size={16} /></div>
              <div className="text-2xl font-bold">{metrics?.totalRoutes || 0}</div>
              <div className="text-xs text-slate-400 font-medium">Trucks</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-emerald-500 mb-1"><Package size={16} /></div>
              <div className="text-2xl font-bold">{Math.round((metrics?.totalWeight || 0)/1000)}k</div>
              <div className="text-xs text-slate-400 font-medium">Total Lbs</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="text-amber-500 mb-1"><DollarSign size={16} /></div>
              <div className="text-2xl font-bold">${Math.round((metrics?.totalValue || 0)/1000)}k</div>
              <div className="text-xs text-slate-400 font-medium">Cargo Value</div>
            </div>
          </div>

          {/* Tab Switcher */}
          {routes.length > 0 && (
            <div className="flex p-1 bg-slate-200 rounded-lg">
              <button 
                onClick={() => { setViewMode('delivery'); setSelectedRouteId(null); }}
                className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-2 ${viewMode === 'delivery' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                <Truck size={14} /> Deliveries ({deliveryRoutes.length})
              </button>
              <button 
                onClick={() => { setViewMode('willcall'); setSelectedRouteId(null); }}
                className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all flex items-center justify-center gap-2 ${viewMode === 'willcall' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                <Store size={14} /> Will Call ({willCallRoutes.length})
              </button>
            </div>
          )}

          {/* Route List / Will Call List */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex-1 flex flex-col overflow-hidden min-h-[300px]">
            {viewMode === 'delivery' && (
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-bold text-slate-800 flex items-center gap-2">
                    <LayoutDashboard size={18} className="text-slate-400" />
                    Delivery Routes
                </h2>
                </div>
            )}
            
            {viewMode === 'willcall' && routes.length > 0 && (
                <div className="bg-amber-50 border-b border-amber-100 p-4">
                     <h3 className="text-amber-900 font-bold text-sm flex items-center gap-2 mb-3">
                        <Store size={16} /> Will Call Totals
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                        <div className="bg-white/60 p-2 rounded border border-amber-100 text-center">
                            <div className="text-[9px] text-amber-600 font-bold uppercase">Orders</div>
                            <div className="text-sm font-bold text-amber-900">{wcStats.orders}</div>
                        </div>
                        <div className="bg-white/60 p-2 rounded border border-amber-100 text-center">
                            <div className="text-[9px] text-amber-600 font-bold uppercase">Weight</div>
                            <div className="text-sm font-bold text-amber-900">{wcStats.weight.toLocaleString()}</div>
                        </div>
                        <div className="bg-white/60 p-2 rounded border border-amber-100 text-center">
                            <div className="text-[9px] text-amber-600 font-bold uppercase">Value</div>
                            <div className="text-sm font-bold text-amber-900">${Math.round(wcStats.value/1000)}k</div>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {routes.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-sm italic">
                  Upload a CSV to generate routes...
                </div>
              ) : displayedRouteList.length === 0 ? (
                 <div className="p-8 text-center text-slate-400 text-xs italic">
                     No {viewMode === 'willcall' ? 'Will Call' : 'Delivery'} routes found.
                 </div>
              ) : (
                displayedRouteList.map((route) => {
                  return (
                    <button
                      key={route.routeId}
                      onClick={() => setSelectedRouteId(route.routeId === selectedRouteId ? null : route.routeId)}
                      onDragOver={handleDragOver}
                      onDragEnter={() => handleRouteDragEnter(route.routeId)}
                      onDrop={(e) => handleRouteDrop(e, route.routeId)}
                      onDragLeave={() => setDragOverRouteId(null)}
                      className={`w-full text-left p-4 rounded-lg border transition-all relative ${
                        dragOverRouteId === route.routeId ? 'border-dashed border-2 border-emerald-500 bg-emerald-50' :
                        selectedRouteId === route.routeId 
                          ? (route.isWillCall ? 'bg-amber-100 border-amber-300 shadow-sm' : 'bg-blue-50 border-blue-200 shadow-sm') 
                          : (route.isWillCall ? 'bg-amber-50/50 border-amber-100 hover:border-amber-300' : 'bg-slate-50 border-slate-100 hover:border-slate-300')
                      }`}
                    >
                      {dragOverRouteId === route.routeId && (
                         <div className="absolute inset-0 flex items-center justify-center bg-white/50 rounded-lg z-10">
                            <span className="text-emerald-700 font-bold text-xs flex items-center gap-1">
                                <ArrowRightLeft size={14} /> Drop to Move Here
                            </span>
                         </div>
                      )}
                      <div className="flex justify-between items-start mb-1">
                        <div className="flex flex-col">
                          <span className={`font-bold ${route.isWillCall ? 'text-amber-900' : 'text-slate-800'}`}>
                            {route.routeName}
                          </span>
                          {route.isWillCall && (
                            <span className="text-[10px] text-amber-700 font-bold flex items-center gap-1 uppercase tracking-wider mt-0.5">
                              Pickup
                            </span>
                          )}
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 border rounded-full font-bold ${route.isWillCall ? 'bg-white border-amber-200 text-amber-600' : 'bg-white border-slate-200 text-slate-500'}`}>
                          {route.routeId}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 font-medium mt-2">
                        <span className="flex items-center gap-1"><MapIcon size={12} /> {route.stops.length} orders</span>
                        <span className="flex items-center gap-1"><Package size={12} /> {Math.round(route.totalWeight)} lbs</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Center/Right Column: Map & Stop Details */}
        <div className="col-span-12 lg:col-span-9 flex flex-col gap-6 h-full overflow-hidden">
          <div className="flex-1 relative min-h-[400px]">
            {/* Map Component - Only show delivery routes in map */}
            <RouteMap routes={deliveryRoutes} selectedRouteId={selectedRouteId} />
            
            {/* Overlay for Route Info if selected (Works for both delivery and will call) */}
            {selectedRoute && (
              <div className="absolute top-4 right-4 z-[1000] w-80 bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200 shadow-xl p-4 animate-in fade-in slide-in-from-right-4 max-h-[90%] flex flex-col">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h3 className="font-bold text-slate-900 line-clamp-1">{selectedRoute.routeName}</h3>
                    <p className="text-[10px] text-slate-500 font-medium uppercase tracking-tight">
                        {selectedRoute.isWillCall ? 'Pickup Orders List' : 'Drag to Reorder Stops'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                     {!selectedRoute.isWillCall && (
                         <button 
                            onClick={handleReoptimize}
                            title="Re-optimize Route Path"
                            className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                        >
                            <RefreshCw size={18} />
                        </button>
                     )}
                    <button 
                        onClick={handleShareClick}
                        title={selectedRoute.isWillCall ? "Share Manifest" : "Send to Driver"}
                        className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                        <Share2 size={18} />
                    </button>
                    <button onClick={() => setSelectedRouteId(null)} className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg">
                        <X size={18} />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-hidden flex flex-col gap-3">
                  <div className={`grid grid-cols-2 gap-2 text-[10px] font-bold  bg-slate-100 p-2 rounded border border-slate-200 ${selectedRoute.isWillCall ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-slate-500'}`}>
                    <div className="flex flex-col">
                      <span className={selectedRoute.isWillCall ? "text-amber-600" : "text-slate-400"}>TOTAL ORDERS</span>
                      <span className="text-slate-800">{selectedRoute.stops.length}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className={selectedRoute.isWillCall ? "text-amber-600" : "text-slate-400"}>TOTAL WEIGHT</span>
                      <span className="text-slate-800">{Math.round(selectedRoute.totalWeight).toLocaleString()} lbs</span>
                    </div>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {selectedRoute.optimizedOrder.map((stop, i) => (
                      <div 
                        key={stop.id} 
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, i, selectedRoute.routeId)}
                        onDragOver={handleDragOver}
                        onDrop={(e) => handleStopListDrop(e, i)}
                        className={`text-xs p-3 bg-white border rounded-lg flex gap-3 transition-colors group cursor-move hover:border-blue-200
                          ${draggedItem?.index === i && draggedItem.routeId === selectedRoute.routeId ? 'opacity-50 border-blue-400 border-dashed bg-blue-50' : 'border-slate-100'}
                        `}
                      >
                         <div className={`flex flex-col justify-center transition-colors ${selectedRoute.isWillCall ? 'text-amber-300' : 'text-slate-300 group-hover:text-blue-400'}`}>
                           {selectedRoute.isWillCall ? <Store size={14} /> : <GripVertical size={14} />}
                         </div>
                        <span className={`w-6 h-6 flex-shrink-0 text-white rounded-full flex items-center justify-center font-bold text-[10px] shadow-sm ${selectedRoute.isWillCall ? 'bg-amber-500' : 'bg-blue-600'}`}>
                          {selectedRoute.isWillCall ? '-' : i + 1}
                        </span>
                        <div className="flex-1">
                          <div className="font-bold text-slate-900 line-clamp-1">{stop.customerName}</div>
                          <div className="text-slate-500 text-[10px] mt-0.5 italic">{stop.address}, {stop.city}</div>
                          <div className={`flex gap-3 mt-1.5 text-[9px] font-bold uppercase ${selectedRoute.isWillCall ? 'text-amber-600' : 'text-blue-500'}`}>
                            <span>{stop.totalWeight} lbs</span>
                            <span>{stop.totalPieces} pcs</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-auto pt-3 border-t border-slate-100 text-[10px] text-slate-400 italic text-center">
                    Starts/Ends at Miller St. Anaheim
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Details (Hidden if no file) */}
          {deliveryRoutes.length > 0 && (
            <div className="h-48 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                  <Package size={14} /> Truck Capacity Monitoring
                </span>
                <span className="text-xs text-slate-400 font-medium italic">Base: 5,000 lbs threshold</span>
              </div>
              <div className="flex-1 overflow-x-auto p-4 flex gap-4 custom-scrollbar">
                {deliveryRoutes.map(r => (
                  <div 
                    key={r.routeId} 
                    onClick={() => { setSelectedRouteId(r.routeId); setViewMode('delivery'); }}
                    onDragOver={handleDragOver}
                    onDragEnter={() => handleRouteDragEnter(r.routeId)}
                    onDrop={(e) => handleRouteDrop(e, r.routeId)}
                    onDragLeave={() => setDragOverRouteId(null)}
                    className={`min-w-[220px] border rounded-xl p-4 transition-all cursor-pointer relative ${
                      dragOverRouteId === r.routeId ? 'border-dashed border-2 border-emerald-500 bg-emerald-50 scale-105 shadow-lg' :
                      selectedRouteId === r.routeId 
                        ? 'bg-blue-50 border-blue-300 shadow-inner'
                        : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                     {dragOverRouteId === r.routeId && (
                         <div className="absolute inset-0 flex items-center justify-center bg-white/50 rounded-xl z-10 pointer-events-none">
                             <div className="bg-emerald-600 text-white rounded-full p-2 shadow-lg">
                                <ArrowRightLeft size={20} />
                             </div>
                         </div>
                      )}
                    <div className="text-xs font-bold text-slate-800 mb-2 flex justify-between">
                      <span className="line-clamp-1">{r.routeName}</span>
                      <span className="text-slate-400">{r.stops.length}s</span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                        <div 
                          className={`h-full transition-all duration-500 ${r.totalWeight > 5000 ? 'bg-red-500' : 'bg-blue-500'}`} 
                          style={{ width: `${Math.min((r.totalWeight / 5000) * 100, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-slate-500">LOAD</span>
                        <span className={r.totalWeight > 5000 ? 'text-red-600' : 'text-slate-600'}>
                          {Math.round(r.totalWeight).toLocaleString()} / 5,000 lbs
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
      )}

      {/* Share / Dispatch Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-[2050] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full flex flex-col overflow-hidden animate-in zoom-in-95">
             <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
               <h3 className="font-bold text-slate-800 flex items-center gap-2">
                 <Share2 size={18} className="text-blue-600" /> {dispatchText.includes("WILL CALL") ? "Share Manifest" : "Dispatch Route"}
               </h3>
               <button onClick={() => setShowShareModal(false)} className="text-slate-400 hover:text-slate-600">
                 <X size={20} />
               </button>
             </div>
             
             <div className="p-6">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 font-mono h-48 overflow-y-auto mb-4 whitespace-pre-wrap custom-scrollbar">
                    {dispatchText}
                </div>

                <div className="space-y-3">
                   {masterMapLink && (
                       <a 
                         href={masterMapLink} 
                         target="_blank" 
                         rel="noopener noreferrer"
                         className="block text-center text-xs font-bold text-blue-600 hover:underline mb-2"
                       >
                         Open Multi-Stop Route in Google Maps ↗
                       </a>
                   )}

                   <button onClick={copyToClipboard} className="w-full flex items-center justify-center gap-2 p-3 bg-slate-900 text-white rounded-lg font-bold hover:bg-slate-800 transition-colors">
                      <Copy size={16} /> Copy to Clipboard
                   </button>
                   
                   <div className="grid grid-cols-2 gap-3">
                      <button onClick={sendEmail} className="flex items-center justify-center gap-2 p-3 border border-slate-200 text-slate-700 rounded-lg font-bold hover:bg-slate-50 transition-colors">
                        <Mail size={16} /> Email
                      </button>
                      <button onClick={sendSMS} className="flex items-center justify-center gap-2 p-3 border border-slate-200 text-slate-700 rounded-lg font-bold hover:bg-slate-50 transition-colors">
                        <MessageSquare size={16} /> SMS
                      </button>
                   </div>
                   <p className="text-[10px] text-center text-slate-400 mt-2">
                      Note: SMS button opens your default messaging app. Content may be truncated on some devices. Use "Copy" for best results with WhatsApp/Teams.
                   </p>
                </div>
             </div>
          </div>
        </div>
      )}

      {/* Intelligence Modal */}
      {showIntelligence && (
        <div className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] flex flex-col overflow-hidden animate-in zoom-in-95">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-blue-600 text-white">
              <div className="flex items-center gap-3">
                <BrainCircuit size={24} />
                <h2 className="text-xl font-bold">Route Intelligence Analysis</h2>
              </div>
              <button onClick={() => setShowIntelligence(false)} className="hover:bg-white/20 p-1 rounded transition-colors">
                <X size={24} />
              </button>
            </div>
            <div className="p-8 overflow-y-auto prose prose-slate max-w-none bg-slate-50">
              <div className="whitespace-pre-wrap text-slate-700 leading-relaxed font-medium bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                {intelligence}
              </div>
            </div>
            <div className="p-6 border-t border-slate-100 flex justify-end bg-white">
              <button 
                onClick={() => setShowIntelligence(false)}
                className="px-6 py-2 bg-slate-900 text-white rounded-lg font-bold hover:bg-slate-800 transition-colors shadow-lg"
              >
                Close Insights
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modern Multi-Step Loading Overlay */}
      {isLoading && (
        <div className="fixed inset-0 z-[9999] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-md w-full relative overflow-hidden animate-in zoom-in-95 duration-300">
            {/* Background decoration */}
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-emerald-500 to-blue-500 animate-gradient-x"></div>
            
            <div className="flex flex-col items-center mb-8">
              <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-4 relative">
                <Truck size={40} className="text-blue-600 relative z-10 animate-bounce" />
                <div className="absolute inset-0 border-4 border-blue-100 rounded-full animate-ping"></div>
              </div>
              <h3 className="text-xl font-bold text-slate-900">Optimizing Logistics</h3>
              <p className="text-sm text-slate-500">AI Engine is processing your manifest</p>
            </div>

            <div className="space-y-4">
              {/* Step 1: Parsing */}
              <div className="flex items-center gap-3 transition-all duration-300">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-500 ${loadingStep === 'parsing' ? 'bg-blue-100 text-blue-600' : (loadingStep === 'geocoding' || loadingStep === 'optimizing' || loadingStep === 'idle') ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                      {loadingStep === 'parsing' ? <Loader2 size={16} className="animate-spin" /> : (loadingStep === 'geocoding' || loadingStep === 'optimizing' || loadingStep === 'idle') ? <CheckCircle2 size={16} /> : <FileText size={16} />}
                  </div>
                  <div className="flex-1">
                      <div className={`text-sm font-bold ${loadingStep === 'parsing' ? 'text-blue-700' : (loadingStep === 'geocoding' || loadingStep === 'optimizing' || loadingStep === 'idle') ? 'text-slate-900' : 'text-slate-400'}`}>Parsing CRM Data</div>
                  </div>
              </div>

              {/* Step 2: Geocoding */}
              <div className="flex items-center gap-3 transition-all duration-300">
                   <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-500 ${loadingStep === 'geocoding' ? 'bg-blue-100 text-blue-600' : (loadingStep === 'optimizing' || loadingStep === 'idle') ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                      {loadingStep === 'geocoding' ? <Loader2 size={16} className="animate-spin" /> : (loadingStep === 'optimizing' || loadingStep === 'idle') ? <CheckCircle2 size={16} /> : <MapIcon size={16} />}
                  </div>
                  <div className="flex-1">
                      <div className={`text-sm font-bold ${loadingStep === 'geocoding' ? 'text-blue-700' : (loadingStep === 'optimizing' || loadingStep === 'idle') ? 'text-slate-900' : 'text-slate-400'}`}>Geocoding Locations</div>
                  </div>
              </div>

              {/* Step 3: Optimizing */}
              <div className="flex items-center gap-3 transition-all duration-300">
                   <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-500 ${loadingStep === 'optimizing' ? 'bg-blue-100 text-blue-600' : (loadingStep === 'idle') ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                      {loadingStep === 'optimizing' ? <Loader2 size={16} className="animate-spin" /> : (loadingStep === 'idle' && !isLoading) ? <CheckCircle2 size={16} /> : <BrainCircuit size={16} />}
                  </div>
                  <div className="flex-1">
                      <div className={`text-sm font-bold ${loadingStep === 'optimizing' ? 'text-blue-700' : (loadingStep === 'idle' && !isLoading) ? 'text-slate-900' : 'text-slate-400'}`}>Calculating Optimal Routes</div>
                  </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Save Route Modal */}
      <SaveRouteModal
        isOpen={showSaveModal}
        onClose={() => setShowSaveModal(false)}
        routes={routes}
        metrics={metrics}
        intelligence={intelligence}
        existingId={activePlanMeta?.id}
        existingName={activePlanMeta?.name}
        existingDate={activePlanMeta?.date}
        existingStatus={activePlanMeta?.status}
        onSuccess={(id) => {
          setActivePlanMeta((prev) => ({ ...prev, id }));
        }}
      />

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f1f5f9;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }
        @keyframes gradient-x {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
        .animate-gradient-x {
          background-size: 200% 200%;
          animation: gradient-x 3s ease infinite;
        }
      `}</style>
    </div>
  );
};

export default App;
