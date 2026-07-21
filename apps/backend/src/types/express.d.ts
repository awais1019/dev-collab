import type { TAccessTokenPayload } from '../utils/jwt.js';

declare global {
  namespace Express {
    interface Request {
      user?: TAccessTokenPayload;
    }
  }
}

export {};