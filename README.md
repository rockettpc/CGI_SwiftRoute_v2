# SwiftRoute Delivery Optimizer

A fleet management and route optimization web application tailored for distribution logistics. SwiftRoute imports CRM delivery orders, aggregates stops, optimizes route sequences using distance heuristics, displays driving routes on interactive maps, leverages Google Gemini AI for geocoding and executive intelligence, and exports driver manifests and PDF reports.

---

## Features

- **CRM CSV Ingestion & Parsing**: Parses CSV exports, handles multi-line order grouping, currency strings, weight/piece aggregations, and automatically segregates standard deliveries from Will Call/pickup orders.
- **Stop Aggregation**: Automatically groups multiple invoices/orders for the same customer location into a single stop.
- **AI Geocoding & Route Intelligence**: Uses Google Gemini AI (`@google/genai`) to batch geocode delivery addresses and generate executive load-balancing summaries and driver safety insights.
- **Route Optimization**: Employs Nearest Neighbor TSP heuristics to sequence stops from and returning to the main warehouse (Anaheim, CA) with a 100-mile operational radius boundary.
- **Interactive Mapping**: Powered by Leaflet and OpenStreetMap with street-level driving polyline routing via OSRM, customized SVG map pins, and stop details (weight, value, piece counts).
- **Drag-and-Drop Route Management**: Interactively reorder stops within a route or move orders between routes with drag-and-drop.
- **Dispatch & Driver Sharing**: Generates Google Maps multi-waypoint navigation links, driver SMS dispatch templates, and email manifests.
- **PDF Export**: Generates professional PDF manifests and dispatch sheets using `jspdf` and `jspdf-autotable`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | React 19, TypeScript, Vite 6 |
| **Styling & UI** | Tailwind CSS, Lucide React Icons |
| **Mapping & GIS** | Leaflet 1.9.4, React-Leaflet 5.0.0, OpenStreetMap, OSRM API |
| **AI / LLM** | Google Gen AI SDK (`@google/genai`) |
| **Reporting / Export** | jsPDF, jsPDF-AutoTable |
| **Containerization** | Docker, Nginx Alpine, Docker Compose |

---

## Project Structure

```
CGI_SwiftRoute_v2/
├── components/
│   └── RouteMap.tsx          # Leaflet map container, markers, polylines, and resize observers
├── services/
│   ├── csvParser.ts          # Custom CSV parsing for CRM manifests
│   ├── geminiService.ts      # Gemini AI batch geocoding & route intelligence
│   ├── optimizer.ts          # Stop aggregation, coordinates enrichment, TSP optimizer
│   └── routingService.ts     # OSRM street-level driving route polyline fetcher
├── App.tsx                   # Main application state, UI dashboard, and dispatch modals
├── constants.tsx             # Warehouse coordinates (Anaheim, CA) and route color palette
├── types.ts                  # TypeScript interfaces (RawOrder, Stop, RouteGroup, etc.)
├── index.html                # HTML entry point
├── index.tsx                 # React application root with Leaflet styling
├── index.css                 # Global CSS and Leaflet container rules
├── vite.config.ts            # Vite configuration with environment variable mapping
├── Dockerfile                # Multi-stage Docker build (Node 22 -> Nginx Alpine)
├── docker-compose.yml        # Docker Compose configuration (Default port: 8080)
├── .env.example              # Environment variables template
└── package.json              # Project dependencies and npm scripts
```

---

## Getting Started

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/) **OR**
- [Node.js](https://nodejs.org/) (v20+ recommended) and `npm`

---

### Option 1: Running with Docker (Recommended)

1. **Configure Environment Variables (Optional):**
   Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
   Add your Gemini API key (optional for AI features):
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   PORT=8080
   ```

2. **Build and Start Container:**
   ```bash
   docker compose up -d --build
   ```

3. **Access Application:**
   Open [http://localhost:8080](http://localhost:8080) in your browser.

4. **Container Management:**
   ```bash
   # View logs
   docker compose logs -f

   # Restart container
   docker compose restart

   # Stop container
   docker compose down
   ```

---

### Option 2: Local Development

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Configure Environment:**
   Create a `.env` file in the root directory:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

3. **Start Development Server:**
   ```bash
   npm run dev
   ```
   Open the local URL displayed in the terminal (defaults to `http://localhost:3000`).

4. **Build for Production:**
   ```bash
   npm run build
   npm run preview
   ```

---

## Configuration & Warehouse Defaults

- **Main Warehouse Location**: Defined in [`constants.tsx`](file:///home/ryan/Documents/webdev/CGI/CGI_SwiftRoute_v2/constants.tsx)
  - Address: `1371 N. Miller St. Anaheim, CA 92806`
  - Coordinates: `33.8582, -117.8543`
- **Operational Boundary**: 100-mile radius overlay centered on the Anaheim distribution hub.
- **Routing Engine**: Project OSRM public demo server (can be swapped for a self-hosted OSRM instance or Google Directions API in [`services/routingService.ts`](file:///home/ryan/Documents/webdev/CGI/CGI_SwiftRoute_v2/services/routingService.ts)).
