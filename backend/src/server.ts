import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDB } from './db.js';
import routePlansRouter from './routes/routePlans.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Route plans API
app.use('/api/routes', routePlansRouter);

// Start server after DB initialization
async function startServer() {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`[Express API] Server listening on port ${PORT}`);
    });
  } catch (error) {
    console.error('[Express API] Startup error:', error);
    process.exit(1);
  }
}

startServer();
