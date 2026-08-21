# SwiftRoute Delivery Optimizer

A fleet management and route optimization web application tailored for distribution logistics. SwiftRoute imports CRM delivery orders, aggregates stops, optimizes route sequences using distance heuristics, displays driving routes on interactive maps, leverages OpenStreetMap Nominatim for geocoding, and exports driver manifests and PDF reports. It also persists saved routes using a Node.js API and a MariaDB database.

---

## Features

- **CRM CSV Ingestion & Parsing**: Parses CSV exports, handles multi-line order grouping, currency strings, weight/piece aggregations, and automatically segregates standard deliveries from Will Call/pickup orders.
- **Geocoding & Stop Aggregation**: Automatically groups multiple invoices/orders for the same customer location into a single stop. Uses OpenStreetMap Nominatim API to batch geocode delivery addresses without requiring an API key.
- **Route Persistence**: Save, update, and manage historical daily route plans in a MariaDB database through a Node.js Express backend.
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
| **Mapping & GIS** | Leaflet 1.9.4, React-Leaflet 5.0.0, OpenStreetMap, OSRM API, Nominatim |
| **Backend API** | Node.js, Express |
| **Database** | MariaDB |
| **Reporting / Export** | jsPDF, jsPDF-AutoTable |
| **Containerization** | Docker, Nginx Alpine, Docker Compose |

---

## Project Structure

```
CGI_SwiftRoute_v2/
├── backend/                  # Node.js Express backend API for database CRUD operations
├── components/
│   ├── RouteMap.tsx          # Leaflet map container, markers, polylines
│   ├── SaveRouteModal.tsx    # Modal for saving/updating routes to MariaDB
│   └── SavedRoutesHistory.tsx# Dashboard for viewing historical saved route plans
├── services/
│   ├── apiService.ts         # Frontend API client for interacting with the backend
│   ├── csvParser.ts          # Custom CSV parsing for CRM manifests
│   ├── optimizer.ts          # Stop aggregation, Nominatim enrichment, TSP optimizer
│   └── routingService.ts     # OSRM street-level driving route polyline fetcher
├── App.tsx                   # Main application state, UI dashboard, and dispatch modals
├── constants.tsx             # Warehouse coordinates (Anaheim, CA) and route color palette
├── types.ts                  # TypeScript interfaces (RawOrder, Stop, RouteGroup, etc.)
├── index.html                # HTML entry point
├── index.tsx                 # React application root with Leaflet styling
├── index.css                 # Global CSS and Leaflet container rules
├── vite.config.ts            # Vite configuration
├── Dockerfile                # Frontend Docker build (Node 22 -> Nginx Alpine)
├── Dockerfile.backend        # Backend Docker build
├── docker-compose.yml        # Multi-container orchestration (App, Backend, DB, phpMyAdmin)
├── scripts/                  # Automated backup scripts (DB and source code)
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
   Modify database passwords and ports if needed:
   ```env
   PORT=8080
   DB_PORT_HOST=3307
   PHPMYADMIN_PORT=8082
   MYSQL_ROOT_PASSWORD=swiftroute_root_secret
   ```

2. **Build and Start Containers:**
   ```bash
   docker compose up -d --build
   ```

3. **Access Application:**
   - Main App: [http://localhost:8080](http://localhost:8080)
   - phpMyAdmin (Database Management): [http://localhost:8082](http://localhost:8082)

4. **Container Management:**
   ```bash
   # View logs
   docker compose logs -f

   # Restart container
   docker compose restart

   # Stop containers
   docker compose down
   ```

---

### Option 2: Local Development

1. **Install Dependencies:**
   ```bash
   # Install frontend dependencies
   npm install

   # Install backend dependencies
   cd backend && npm install
   cd ..
   ```

2. **Configure Environment:**
   Create a `.env` file in the root directory for any local configuration.

3. **Start Development Servers:**
   ```bash
   # In terminal 1 (Frontend):
   npm run dev

   # In terminal 2 (Backend):
   cd backend && npm run dev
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
