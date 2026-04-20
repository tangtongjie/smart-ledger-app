import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { run, get, all } from '../../shared/db';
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

  const existing = get('SELECT id FROM users WHERE email = ?', email) as { id: string } | undefined;
  if (existing) throw new ConflictError('该邮箱已被注册');

  const id = crypto.randomUUID();
  const passwordHash = bcrypt.hashSync(password, 10);
  const token = generateToken(id, username);

  run('INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)', [id, username, email, passwordHash]);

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

  const user = get('SELECT * FROM users WHERE email = ?', email) as any;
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
  const user = get('SELECT id, username, email, created_at FROM users WHERE id = ?', req.user!.userId) as any;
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
    run("UPDATE users SET username = ?, updated_at = datetime('now', '+8 hours') WHERE id = ?", [username, req.user!.userId]);
  }

  const user = get('SELECT id, username, email FROM users WHERE id = ?', req.user!.userId) as any;
  const token = generateToken(user.id, user.username);
  res.json({ user: { id: user.id, username: user.username, email: user.email }, token });
});

// Admin: list all users (temporary, for monitoring)
router.get('/admin/users', async (_req: Request, res: Response) => {
  const users = all('SELECT id, username, email, created_at FROM users ORDER BY created_at DESC');
  res.json(users);
});

// Admin: user stats (record count per user)
router.get('/admin/stats', async (_req: Request, res: Response) => {
  const userStats = all(
    `SELECT u.id, u.username, u.email, u.created_at,
       COUNT(r.id) as record_count,
       COALESCE(SUM(CASE WHEN r.type = 'expense' THEN r.amount ELSE 0 END), 0) as total_expense,
       COALESCE(SUM(CASE WHEN r.type = 'income' THEN r.amount ELSE 0 END), 0) as total_income
     FROM users u
     LEFT JOIN records r ON r.user_id = u.id
     GROUP BY u.id
     ORDER BY record_count DESC`
  );
  const totalRecords = get('SELECT COUNT(*) as count FROM records') as any;
  res.json({ users: userStats, totalRecords: totalRecords.count });
});

export const authRouter = router;
