import jwt from 'jsonwebtoken';

export type TAccessTokenPayload = {
  userId: string;
  role: 'user' | 'admin';
};

const JWT_SECRET = process.env.JWT_SECRET as string;

export function signAccessToken(payload: TAccessTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
}

export function verifyAccessToken(token: string): TAccessTokenPayload {
  return jwt.verify(token, JWT_SECRET) as TAccessTokenPayload;
}             