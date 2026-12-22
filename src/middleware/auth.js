const jwt = require('jsonwebtoken');

function verifyAccess(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) {
        return res.status(401).json({ error: 'Токен не передан' });
    }
    try {
        req.user = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
        next();
    } catch (e) {
        return res.status(401).json({ error: 'Токен недействителен или истёк' });
    }
}

module.exports = { verifyAccess };
