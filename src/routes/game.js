const express = require('express');
const pool = require('../db');
const { verifyAccess } = require('../middleware/auth');

const router = express.Router();

router.get('/ping', (req, res) => res.json({ ok: true }));

// GET /api/progress
router.get('/progress', verifyAccess, async (req, res) => {
    const progress = await pool.query(
        'SELECT current_level, updated_at FROM progress WHERE user_id = $1',
        [req.user.userId]
    );
    const scores = await pool.query(
        'SELECT level, best_time_ms, attempts, achieved_at FROM scores WHERE user_id = $1 ORDER BY level',
        [req.user.userId]
    );
    res.json({
        currentLevel: progress.rows[0]?.current_level ?? 1,
        scores: scores.rows,
    });
});

// PUT /api/progress
router.put('/progress', verifyAccess, async (req, res) => {
    const { level, timeMs } = req.body || {};

    if (!Number.isInteger(level) || level < 1 || level > 6) {
        return res.status(400).json({ error: 'Уровень должен быть числом от 1 до 6' });
    }
    if (!Number.isInteger(timeMs) || timeMs <= 0) {
        return res.status(400).json({ error: 'Время должно быть положительным целым числом в мс' });
    }

    // Прогресс двигаем только вперёд — назад откатиться нельзя
    await pool.query(
        `INSERT INTO progress (user_id, current_level, updated_at)
 VALUES ($1, $2, NOW())
 ON CONFLICT (user_id) DO UPDATE
 SET current_level = GREATEST(progress.current_level, EXCLUDED.current_level),
     updated_at = NOW()`,
        [req.user.userId, level]
    );

    // Записываем лучшее время: UPSERT, при повторном прохождении оставляем минимум
    await pool.query(
        `INSERT INTO scores (user_id, level, best_time_ms, attempts)
 VALUES ($1, $2, $3, 1)
 ON CONFLICT (user_id, level) DO UPDATE
 SET best_time_ms = LEAST(scores.best_time_ms, EXCLUDED.best_time_ms),
     attempts = scores.attempts + 1,
     achieved_at = NOW()`,
        [req.user.userId, level, timeMs]
    );

    const result = await pool.query(
        'SELECT level, best_time_ms, attempts FROM scores WHERE user_id = $1 AND level = $2',
        [req.user.userId, level]
    );
    res.json({ score: result.rows[0] });
});

// GET /api/leaderboard?level=1
router.get('/leaderboard', async (req, res) => {
    const level = Number(req.query.level);
    if (!Number.isInteger(level) || level < 1 || level > 6) {
        return res.status(400).json({ error: 'Укажите уровень от 1 до 6: ?level=1' });
    }
    const top = await pool.query(
        `SELECT u.login, s.best_time_ms, s.achieved_at
 FROM scores s
 JOIN users u ON u.id = s.user_id
 WHERE s.level = $1
 ORDER BY s.best_time_ms ASC, s.achieved_at ASC
 LIMIT 10`,
        [level]
    );
    res.json({ level, top: top.rows });
});
// POST /api/game/reset — начать игру заново
router.post('/game/reset', verifyAccess, async (req, res) => {
    await pool.query(
        'UPDATE progress SET current_level = 1, updated_at = NOW() WHERE user_id = $1',
        [req.user.userId]
    );
    res.json({ ok: true });
});

module.exports = router;
