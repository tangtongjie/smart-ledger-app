import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../../shared/db';
import { config } from '../../shared/config';
import { ValidationError, ConflictError, UnauthorizedError } from '../../shared/errors';
import { authenticate } from '../../shared/middleware/auth';
import crypto from 'crypto';

const router = Router();

const registerSchema = z.object({
  username: z.string().min(2, '用户名至少2个字符').max(20, '用户名最多20个字符'),
  email: z.string().email('请输入有效的邮箱地址'),
  password: z.string().min(6, '密码至少6个字符'),
});

const loginSchema = z.object({
  email: z.string().email('请输入有效的邮箱地址'),
  password: z.string().min(1, '请输入密码'),
});

function generateToken(userId: string, username: string): string {
  return jwt.sign({ userId, username }, config.jwt.secret, { expiresIn: config.jwt.expiresIn });
}

// Register
router.post('/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ValidationError('输入验证失败', parsed.error.errors.map(e => ({
      field: e.path.join('.'),
      message: e.message,
    })));
  }

  const { username, email, password } = parsed.data;

  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows.length > 0) throw new ConflictError('该邮箱已被注册');

  const id = crypto.randomUUID();
  const passwordHash = bcrypt.hashSync(password, 10);
  const token = generateToken(id, username);

  await query(
    'INSERT INTO users (id, username, email, password_hash) VALUES ($1, $2, $3, $4)',
    [id, username, email, passwordHash]
  );

  res.status(201).json({
    user: { id, username, email },
    token,
  });
});

// Login
router.post('/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ValidationError('输入验证失败', parsed.error.errors.map(e => ({
      field: e.path.join('.'),
      message: e.message,
    })));
  }

  const { email, password } = parsed.data;

  const result = await query('SELECT * FROM users WHERE email = $1', [email]);
  const user = result.rows[0];
  if (!user) throw new UnauthorizedError('邮箱或密码错误');

  const valid = bcrypt.compareSync(password, user.password_hash);
  if (!valid) throw new UnauthorizedError('邮箱或密码错误');

  const token = generateToken(user.id, user.username);

  res.json({
    user: { id: user.id, username: user.username, email: user.email },
    token,
  });
});

// Get current user
router.get('/me', authenticate, async (req: Request, res: Response) => {
  const result = await query('SELECT id, username, email, created_at FROM users WHERE id = $1', [req.user!.userId]);
  const user = result.rows[0];
  if (!user) throw new UnauthorizedError();
  res.json({ id: user.id, username: user.username, email: user.email, createdAt: user.created_at });
});

// Update profile
router.put('/profile', authenticate, async (req: Request, res: Response) => {
  const schema = z.object({ username: z.string().min(2).max(20).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  const { username } = parsed.data;
  if (username) {
    await query('UPDATE users SET username = $1, updated_at = NOW() WHERE id = $2', [username, req.user!.userId]);
  }

  const result = await query('SELECT id, username, email FROM users WHERE id = $1', [req.user!.userId]);
  const user = result.rows[0];
  const token = generateToken(user.id, user.username);
  res.json({ user: { id: user.id, username: user.username, email: user.email }, token });
});

export const authRouter = router;
