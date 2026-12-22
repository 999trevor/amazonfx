import jwt from "jsonwebtoken";
import { config } from "./config.js";
import { pool } from "./db.js";

export function createAccessToken(user) {
  return jwt.sign(
    { sub: String(user.id), ver: user.token_version },
    config.jwtSecret,
    {
      algorithm: "HS256",
      expiresIn: "8h",
      issuer: "amazonfx-api",
      audience: "amazonfx-app",
    },
  );
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    res.status(403).json({ error: "Administrator access is required." });
    return;
  }
  next();
}

// Middleware to check if user is authenticated (for frontend route protection)
export async function checkUserAuth(req, res, next) {
  const authorization = req.get("authorization");
  const bearerToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : undefined;
  const token = bearerToken ?? req.cookies?.afx_session;
  
  try {
    const user = token ? await getActiveSessionUser(token) : null;
    if (!user) {
      res.status(401).json({ authenticated: false });
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ authenticated: false });
      return;
    }
    next(error);
  }
}

export async function getActiveSessionUser(token) {
  const payload = jwt.verify(token, config.jwtSecret, {
    algorithms: ["HS256"],
    issuer: "amazonfx-api",
    audience: "amazonfx-app",
  });
  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    !Number.isSafeInteger(payload.ver) ||
    payload.ver < 0
  ) {
    return null;
  }

  const [users] = await pool.execute(
    "SELECT id, public_id, name, email, role, status, token_version FROM users WHERE id = ? LIMIT 1",
    [payload.sub],
  );
  const user = users[0];
  if (
    !user ||
    user.status !== "active" ||
    Number(user.token_version) !== payload.ver
  ) {
    return null;
  }

  return {
    id: user.id,
    public_id: user.public_id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

async function authenticateUser(req, res, next, optional = false) {
  const authorization = req.get("authorization");
  const bearerToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : undefined;
  const token = bearerToken ?? req.cookies?.afx_session;
  if (!token) {
    if (optional) {
      next();
      return;
    }
    res.status(401).json({ error: "Authentication is required." });
    return;
  }

  try {
    const user = await getActiveSessionUser(token);
    if (!user) {
      res.status(401).json({ error: "The access token is invalid or expired." });
      return;
    }
    req.user = user;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: "The access token is invalid or expired." });
      return;
    }
    next(error);
  }
}

export function requireUser(req, res, next) {
  return authenticateUser(req, res, next);
}

export function optionalUser(req, res, next) {
  return authenticateUser(req, res, next, true);
}
