import jwt from "jsonwebtoken";

function getToken(req) {
  const authorization = req.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    return authorization.slice(7).trim();
  }
  return req.cookies?.token;
}

export function requireAuth(req, res, next) {
  const token = getToken(req);
  if (!token) {
    return res.status(401).json({ message: "Authentication required." });
  }

  try {
    const claims = jwt.verify(token, process.env.JWT_SECRET);
    if (
      !claims ||
      typeof claims !== "object" ||
      !/^[a-f\d]{24}$/i.test(claims.id || "") ||
      typeof claims.username !== "string" ||
      !["citizen", "admin"].includes(claims.role)
    ) {
      return res.status(401).json({ message: "Invalid or expired authentication token." });
    }
    req.user = claims;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired authentication token." });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "You are not authorized to perform this action." });
    }
    return next();
  };
}
