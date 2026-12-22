const path = require('path');
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'client')));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api/auth', authRoutes);
app.use('/api', gameRoutes);

app.use((err, req, res, next) => {
console.error(err);
res.status(500).json({ error: 'Vnutrennyaya oshibka servera' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server started: http://localhost:${PORT}`));
