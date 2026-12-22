const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../db');

const router = express.Router();
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function issueTokens(userId) {
    const jti = crypto.randomUUID();
    const accessToken = jwt.sign(
        { userId },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '15m' }
    );
    const refreshToken = jwt.sign(
        { userId, jti },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
    );
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    return { accessToken, refreshToken, jti, expiresAt };
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
    const { login, email, password } = req.body || {};

    if (typeof login !== 'string' || login.length < 3 || login.length > 20) {
        return res.status(400).json({ error: 'Логин должен быть от 3 до 20 символов' });
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Некорректный email' });
    }
    if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Пароль должен быть не короче 8 символов' });
    }

    const hash = await bcrypt.hash(password, 10);
    try {
        const result = await pool.query(
            'INSERT INTO users (login, email, password_hash) VALUES ($1, $2, $3) RETURNING id, login, email',
            [login, email, hash]
        );
        const user = result.rows[0];
        await pool.query('INSERT INTO progress (user_id) VALUES ($1)', [user.id]);
        res.status(201).json({ user });
    } catch (e) {
        if (e.code === '23505') {
            const field = e.constraint.includes('email') ? 'email' : 'Логин';
            return res.status(409).json({ error: `${field} уже занят` });
        }
        throw e;
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    const { login, password } = req.body || {};
    if (typeof login !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'Нужны login и password' });
    }

    const result = await pool.query(
        'SELECT id, password_hash FROM users WHERE login = $1 OR email = $1',
        [login]
    );
    const user = result.rows[0];
    const ok = user && await bcrypt.compare(password, user.password_hash);
    if (!ok) {
        return res.status(401).json({ error: 'Неверный логин или пароль' });
    }

    const { accessToken, refreshToken, jti, expiresAt } = issueTokens(user.id);
    await pool.query(
        'INSERT INTO refresh_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
        [user.id, sha256(refreshToken), expiresAt]
    );
    res.json({ accessToken, refreshToken });
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
    const { refreshToken } = req.body || {};
    if (typeof refreshToken !== 'string') {
        return res.status(400).json({ error: 'Нужен refreshToken' });
    }

    let payload;
    try {
        payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch (e) {
        return res.status(401).json({ error: 'Refresh-токен недействителен или истёк' });
    }

    // Ищем сессию по хэшу: токен в открытом виде в БД не хранится
    const stored = await pool.query(
        'SELECT id, expires_at, revoked FROM refresh_sessions WHERE token_hash = $1',
        [sha256(refreshToken)]
    );
    const session = stored.rows[0];
    if (!session || session.revoked || new Date(session.expires_at) < new Date()) {
        return res.status(401).json({ error: 'Сессия отозвана или истекла' });
    }

    // Ротация: старую сессию отзываем, выдаём новую пару
    await pool.query(
        'UPDATE refresh_sessions SET revoked = TRUE WHERE id = $1',
        [session.id]
    );
    const { accessToken, refreshToken: newRefresh, expiresAt } = issueTokens(payload.userId);
    await pool.query(
        'INSERT INTO refresh_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
        [payload.userId, sha256(newRefresh), expiresAt]
    );
    res.json({ accessToken, refreshToken: newRefresh });
});

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
    const { refreshToken } = req.body || {};
    if (typeof refreshToken === 'string') {
        await pool.query(
            'UPDATE refresh_sessions SET revoked = TRUE WHERE token_hash = $1',
            [sha256(refreshToken)]
        );
    }
    res.json({ message: 'Выход выполнен' });
});

// GET /api/auth/me
router.get('/me', require('../middleware/auth').verifyAccess, async (req, res) => {
    const result = await pool.query(
        'SELECT id, login, email, created_at FROM users WHERE id = $1',
        [req.user.userId]
    );
    if (!result.rows[0]) {
        return res.status(404).json({ error: 'Пользователь не найден' });
    }
    res.json({ user: result.rows[0] });
});

module.exports = router;
