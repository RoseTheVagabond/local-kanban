const fs = require('fs');
const path = require('path');
const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // serves src/public at /

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Wrap async handlers so a thrown error becomes a 500 instead of crashing/hanging
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);

app.get('/health', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT now() AS time');
  res.json({ status: 'ok', dbTime: rows[0].time });
}));

// The whole board in one request: columns, each with its ordered cards
app.get('/api/board', wrap(async (req, res) => {
  const cols = (await pool.query('SELECT * FROM columns ORDER BY position')).rows;
  const cards = (await pool.query('SELECT * FROM cards ORDER BY position')).rows;
  res.json(cols.map((c) => ({ ...c, cards: cards.filter((k) => k.column_id === c.id) })));
}));

app.post('/api/cards', wrap(async (req, res) => {
  const { column_id, title, description = '' } = req.body;
  if (!column_id || !title?.trim()) return res.status(400).json({ error: 'column_id and title required' });
  // $1, $2... are parameters: never concatenate user input into SQL (SQL injection!)
  const { rows } = await pool.query(
    `INSERT INTO cards (column_id, title, description, position)
     VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position) + 1, 0) FROM cards WHERE column_id = $1))
     RETURNING *`,
    [column_id, title.trim(), description]
  );
  res.status(201).json(rows[0]);
}));

app.patch('/api/cards/:id', wrap(async (req, res) => {
  const { title, description } = req.body;
  const { rows } = await pool.query(
    `UPDATE cards SET title = COALESCE($2, title), description = COALESCE($3, description)
     WHERE id = $1 RETURNING *`,
    [req.params.id, title, description]
  );
  rows[0] ? res.json(rows[0]) : res.status(404).json({ error: 'not found' });
}));

// Move a card to a column at a given index. Runs in a transaction: all-or-nothing.
app.put('/api/cards/:id/move', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const { column_id, position } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = (await client.query('SELECT column_id FROM cards WHERE id = $1', [id])).rows[0];
    if (!cur) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'not found' }); }

    // Order of target column without the moving card, then insert it at `position`
    const ids = (await client.query(
      'SELECT id FROM cards WHERE column_id = $1 AND id <> $2 ORDER BY position', [column_id, id]
    )).rows.map((r) => r.id);
    ids.splice(Math.min(Math.max(position, 0), ids.length), 0, id);

    await client.query('UPDATE cards SET column_id = $1 WHERE id = $2', [column_id, id]);
    await renumber(client, ids);
    if (cur.column_id !== column_id) { // close the gap in the source column
      const src = (await client.query(
        'SELECT id FROM cards WHERE column_id = $1 ORDER BY position', [cur.column_id]
      )).rows.map((r) => r.id);
      await renumber(client, src);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release(); // always give the connection back to the pool
  }
}));

async function renumber(client, ids) {
  for (let i = 0; i < ids.length; i++) {
    await client.query('UPDATE cards SET position = $1 WHERE id = $2', [i, ids[i]]);
  }
}

app.delete('/api/cards/:id', wrap(async (req, res) => {
  await pool.query('DELETE FROM cards WHERE id = $1', [req.params.id]);
  res.status(204).end();
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'internal error' });
});

(async () => {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  app.listen(3000, () => console.log('Kanban listening on :3000'));
})().catch((e) => { console.error(e); process.exit(1); });
