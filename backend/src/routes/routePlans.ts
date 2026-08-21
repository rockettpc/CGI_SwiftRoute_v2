import { Router, Request, Response } from 'express';
import { pool } from '../db.js';
import { ResultSetHeader, RowDataPacket } from 'mysql2';

const router = Router();

// GET /api/routes - List all saved route plans with search & date filtering
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, startDate, endDate, status } = req.query;
    
    let query = `
      SELECT id, plan_name, route_date, status, total_routes, total_stops, 
             total_weight, total_value, raw_filename, ai_intelligence, created_at, updated_at
      FROM route_plans
      WHERE 1=1
    `;
    const params: any[] = [];

    if (search && typeof search === 'string') {
      query += ` AND (plan_name LIKE ? OR raw_filename LIKE ?)`;
      params.push(`%${search}%`, `%${search}%`);
    }

    if (status && typeof status === 'string' && status !== 'all') {
      query += ` AND status = ?`;
      params.push(status);
    }

    if (startDate && typeof startDate === 'string') {
      query += ` AND route_date >= ?`;
      params.push(startDate);
    }

    if (endDate && typeof endDate === 'string') {
      query += ` AND route_date <= ?`;
      params.push(endDate);
    }

    query += ` ORDER BY route_date DESC, created_at DESC`;

    const [rows] = await pool.query<RowDataPacket[]>(query, params);
    res.json(rows);
  } catch (error) {
    console.error('Error fetching route plans:', error);
    res.status(500).json({ error: 'Failed to fetch saved route plans' });
  }
});

// GET /api/routes/:id - Get a specific route plan with full route_data JSON
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM route_plans WHERE id = ?',
      [id]
    );

    if (rows.length === 0) {
      res.status(404).json({ error: 'Route plan not found' });
      return;
    }

    const plan = rows[0];
    plan.route_data = JSON.parse(plan.route_data);
    res.json(plan);
  } catch (error) {
    console.error('Error fetching route plan detail:', error);
    res.status(500).json({ error: 'Failed to fetch route plan details' });
  }
});

// POST /api/routes - Save a new route plan
router.post('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      planName,
      routeDate,
      status = 'active',
      totalRoutes = 0,
      totalStops = 0,
      totalWeight = 0,
      totalValue = 0,
      rawFilename,
      routeData,
      aiIntelligence,
    } = req.body;

    if (!planName || !routeDate || !routeData) {
      res.status(400).json({ error: 'planName, routeDate, and routeData are required' });
      return;
    }

    const routeDataJson = JSON.stringify(routeData);

    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO route_plans 
       (plan_name, route_date, status, total_routes, total_stops, total_weight, total_value, raw_filename, route_data, ai_intelligence)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        planName,
        routeDate,
        status,
        totalRoutes,
        totalStops,
        totalWeight,
        totalValue,
        rawFilename || null,
        routeDataJson,
        aiIntelligence || null,
      ]
    );

    res.status(201).json({
      message: 'Route plan saved successfully',
      id: result.insertId,
    });
  } catch (error) {
    console.error('Error saving route plan:', error);
    res.status(500).json({ error: 'Failed to save route plan' });
  }
});

// PUT /api/routes/:id - Update an existing route plan
router.put('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      planName,
      routeDate,
      status,
      totalRoutes,
      totalStops,
      totalWeight,
      totalValue,
      routeData,
      aiIntelligence,
    } = req.body;

    const [existing] = await pool.query<RowDataPacket[]>(
      'SELECT id FROM route_plans WHERE id = ?',
      [id]
    );

    if (existing.length === 0) {
      res.status(404).json({ error: 'Route plan not found' });
      return;
    }

    let updateFields: string[] = [];
    let params: any[] = [];

    if (planName !== undefined) {
      updateFields.push('plan_name = ?');
      params.push(planName);
    }
    if (routeDate !== undefined) {
      updateFields.push('route_date = ?');
      params.push(routeDate);
    }
    if (status !== undefined) {
      updateFields.push('status = ?');
      params.push(status);
    }
    if (totalRoutes !== undefined) {
      updateFields.push('total_routes = ?');
      params.push(totalRoutes);
    }
    if (totalStops !== undefined) {
      updateFields.push('total_stops = ?');
      params.push(totalStops);
    }
    if (totalWeight !== undefined) {
      updateFields.push('total_weight = ?');
      params.push(totalWeight);
    }
    if (totalValue !== undefined) {
      updateFields.push('total_value = ?');
      params.push(totalValue);
    }
    if (routeData !== undefined) {
      updateFields.push('route_data = ?');
      params.push(JSON.stringify(routeData));
    }
    if (aiIntelligence !== undefined) {
      updateFields.push('ai_intelligence = ?');
      params.push(aiIntelligence);
    }

    if (updateFields.length === 0) {
      res.status(400).json({ error: 'No fields provided for update' });
      return;
    }

    params.push(id);
    const query = `UPDATE route_plans SET ${updateFields.join(', ')} WHERE id = ?`;

    await pool.query(query, params);
    res.json({ message: 'Route plan updated successfully' });
  } catch (error) {
    console.error('Error updating route plan:', error);
    res.status(500).json({ error: 'Failed to update route plan' });
  }
});

// DELETE /api/routes/:id - Delete a saved route plan
router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const [result] = await pool.query<ResultSetHeader>(
      'DELETE FROM route_plans WHERE id = ?',
      [id]
    );

    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Route plan not found' });
      return;
    }

    res.json({ message: 'Route plan deleted successfully' });
  } catch (error) {
    console.error('Error deleting route plan:', error);
    res.status(500).json({ error: 'Failed to delete route plan' });
  }
});

export default router;
