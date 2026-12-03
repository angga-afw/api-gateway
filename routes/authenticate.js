const jwt = require('jsonwebtoken');

module.exports = (secret) => {
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET must be configured');
  }

  return (req, res, next) => {
    const match = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
    if (!match) {
      return res.status(401).json({ error: 'Bearer token required' });
    }

    try {
      jwt.verify(match[1], secret, {
        algorithms: ['HS256'],
        issuer: 'pengguna',
        audience: ['gateway','product-service']
      });
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
      return next(error);
    }

    next();
  };
};
