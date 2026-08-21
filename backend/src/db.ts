import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const DB_HOST = process.env.DB_HOST || 'mariadb';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_USER = process.env.DB_USER || 'swiftroute_user';
const DB_PASSWORD = process.env.DB_PASSWORD || 'swiftroute_pass';
const DB_NAME = process.env.DB_NAME || 'swiftroute_db';

export const pool = mysql.createPool({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

export async function initDB(retries = 10, delay = 3000): Promise<void> {
  for (let i = 1; i <= retries; i++) {
    try {
      console.log(`[DB Init] Attempting connection to MariaDB (${DB_HOST}:${DB_PORT})... (Attempt ${i}/${retries})`);
      const connection = await pool.getConnection();
      console.log('[DB Init] Successfully connected to MariaDB database!');

      // Create route_plans table
      const createTableQuery = `
        CREATE TABLE IF NOT EXISTS route_plans (
          id INT AUTO_INCREMENT PRIMARY KEY,
          plan_name VARCHAR(255) NOT NULL,
          route_date DATE NOT NULL,
          status ENUM('draft', 'active', 'completed', 'archived') DEFAULT 'active',
          total_routes INT DEFAULT 0,
          total_stops INT DEFAULT 0,
          total_weight DECIMAL(10,2) DEFAULT 0,
          total_value DECIMAL(10,2) DEFAULT 0,
          raw_filename VARCHAR(255) NULL,
          route_data LONGTEXT NOT NULL,
          ai_intelligence TEXT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_route_date (route_date),
          INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `;

      await connection.query(createTableQuery);
      console.log('[DB Init] Database schema initialized successfully.');
      connection.release();
      return;
    } catch (err) {
      console.error(`[DB Init Error] Failed connection attempt ${i}:`, err);
      if (i === retries) {
        throw new Error('[DB Init] Could not connect to MariaDB after maximum retries.');
      }
      await new Promise(res => setTimeout(res, delay));
    }
  }
}
