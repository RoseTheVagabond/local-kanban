const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

// Pool = a set of reusable DB connections
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.get('/health', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT now() AS time');
    res.json({ status: 'ok', dbTime: rows[0].time });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.listen(3000, () => console.log('Kanban listening on :3000'));
