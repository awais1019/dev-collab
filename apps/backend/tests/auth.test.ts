import request from 'supertest';
import app from '../src/app.js';
import { connectTestDB, disconnectTestDB, clearTestDB } from './setup.js';

beforeAll(async () => {
  await connectTestDB();
},60000);

afterAll(async () => {
  await disconnectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

const validUser = {
  name: 'Test User',
  email: 'test@example.com',
  password: 'password123',
};

describe('POST /api/auth/register', () => {
  it('registers with valid data and excludes password from response', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.user).not.toHaveProperty('password');
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.accessToken).toBeDefined();
  });

  it('rejects duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(409);
  });

  it('rejects invalid data (short password) with 400', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, password: 'short' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(validUser);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('rejects wrong password with generic 401 message', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'wrongpassword' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid credentials');
  });
});

describe('GET /api/auth/me', () => {
  it('rejects request with no token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

 it('returns current user with a valid token', async () => {
  const registerRes = await request(app).post('/api/auth/register').send(validUser);
  const token = registerRes.body.accessToken;

  const res = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${token}`);


  expect(res.status).toBe(200);
  expect(res.body.user.email).toBe(validUser.email);
});
});

describe('POST /api/auth/refresh + logout', () => {
  it('issues a new access token with a valid refresh cookie', async () => {
    const registerRes = await request(app).post('/api/auth/register').send(validUser);
    const cookie = registerRes.headers['set-cookie'];

    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    console.log(JSON.stringify(registerRes.body));
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });

  it('rejects refresh after logout (revoked token)', async () => {
    const registerRes = await request(app).post('/api/auth/register').send(validUser);
    const cookie = registerRes.headers['set-cookie'];

    await request(app).post('/api/auth/logout').set('Cookie', cookie);
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(401);
  });
});