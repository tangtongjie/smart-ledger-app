import { Router, Request, Response } from 'express';
import { db } from '../../shared/db';
import { authenticate } from '../../shared/middleware/auth';
import { ValidationError } from '../../shared/errors';
import crypto from 'crypto';

const router = Router();

// Get dashboard summary
router.get('/dashboard', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 7) + '-01';

  // Month summary
  const monthStats = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
    FROM records WHERE user_id = ? AND record_date >= ? AND record_date <= ?
  `).get(userId, monthStart, today) as { income: number; expense: number };

  // Today summary
  const todayStats = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
    FROM records WHERE user_id = ? AND record_date = ?
  `).get(userId, today) as { income: number; expense: number };

  // Budgets
  const budgets = db.prepare('SELECT * FROM budgets WHERE user_id = ?').all(userId) as any[];

  // Recent records
  const recentRecords = db.prepare(`
    SELECT r.*, c.name as category_name, c.icon as category_icon, c.parent_id,
      pc.name as parent_category_name
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.user_id = ?
    ORDER BY r.record_date DESC, r.created_at DESC
    LIMIT 5
  `).all(userId);

  // Calculate budget progress
  const budgetProgress = [];
  for (const b of budgets) {
    let spent = 0;
    if (b.period_type === 'daily') {
      const r = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM records WHERE user_id = ? AND type = 'expense' AND record_date = ?").get(userId, today) as { total: number };
      spent = r.total;
    } else if (b.period_type === 'weekly') {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const r = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM records WHERE user_id = ? AND type = 'expense' AND record_date >= ?").get(userId, weekStart.toISOString().slice(0, 10)) as { total: number };
      spent = r.total;
    } else if (b.period_type === 'monthly') {
      spent = monthStats.expense;
    }
    budgetProgress.push({
      ...b,
      spent,
      remaining: Math.max(0, b.amount - spent),
      percentage: b.amount > 0 ? Math.min(100, Math.round((spent / b.amount) * 100)) : 0,
    });
  }

  res.json({
    today: { income: todayStats.income, expense: todayStats.expense },
    month: { income: monthStats.income, expense: monthStats.expense },
    budgets: budgetProgress,
    recentRecords,
  });
});

// Budget CRUD
router.post('/budgets', authenticate, async (req: Request, res: Response) => {
  const { periodType, amount } = req.body;
  if (!['daily', 'weekly', 'monthly'].includes(periodType)) {
    throw new ValidationError('无效的周期类型');
  }
  if (!amount || amount <= 0) throw new ValidationError('预算金额必须大于0');

  const userId = req.user!.userId;
  const id = crypto.randomUUID();

  db.prepare(`
    INSERT INTO budgets (id, user_id, period_type, amount)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, period_type) DO UPDATE SET amount = excluded.amount, updated_at = datetime('now')
  `).run(id, userId, periodType, amount);

  const budget = db.prepare('SELECT * FROM budgets WHERE user_id = ? AND period_type = ?').get(userId, periodType);
  res.status(201).json(budget);
});

router.put('/budgets/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { amount } = req.body;
  if (!amount || amount <= 0) throw new ValidationError('预算金额必须大于0');

  db.prepare("UPDATE budgets SET amount = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").run(amount, id, req.user!.userId);

  const budget = db.prepare('SELECT * FROM budgets WHERE id = ?').get(id);
  res.json(budget);
});

router.delete('/budgets/:id', authenticate, async (req: Request, res: Response) => {
  db.prepare('DELETE FROM budgets WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.userId);
  res.json({ message: '删除成功' });
});

// Trend chart data
router.get('/trend', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { startDate, endDate, period = 'daily' } = req.query;

  if (!startDate || !endDate) throw new ValidationError('请提供起止日期');

  if (period === 'monthly') {
    const data = db.prepare(`
      SELECT strftime('%Y-%m', record_date) as period,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
      FROM records
      WHERE user_id = ? AND record_date >= ? AND record_date <= ?
      GROUP BY strftime('%Y-%m', record_date)
      ORDER BY period
    `).all(userId, startDate, endDate);
    res.json(data);
  } else {
    const data = db.prepare(`
      SELECT record_date as period,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
      FROM records
      WHERE user_id = ? AND record_date >= ? AND record_date <= ?
      GROUP BY record_date
      ORDER BY period
    `).all(userId, startDate, endDate);
    res.json(data);
  }
});

// Category breakdown (pie chart)
router.get('/breakdown', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { startDate, endDate, type = 'expense' } = req.query;

  if (!startDate || !endDate) throw new ValidationError('请提供起止日期');

  const data = db.prepare(`
    SELECT c.id as category_id, c.name as category_name, c.icon as category_icon,
      c.parent_id, pc.name as parent_category_name,
      SUM(r.amount) as total,
      COUNT(r.id) as count
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.user_id = ? AND r.type = ? AND r.record_date >= ? AND r.record_date <= ?
    GROUP BY c.id
    ORDER BY total DESC
  `).all(userId, type, startDate, endDate) as any[];

  const totalAmount = data.reduce((sum, d) => sum + d.total, 0);
  const dataWithPercentage = data.map(d => ({
    ...d,
    total: d.total,
    percentage: totalAmount > 0 ? Math.round((d.total / totalAmount) * 10000) / 100 : 0,
  }));

  res.json({ data: dataWithPercentage, total: totalAmount });
});

// Category drill-down: get records for a specific category
router.get('/category-records', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { categoryId, startDate, endDate } = req.query;

  if (!categoryId) throw new ValidationError('请提供分类ID');

  let sql = `
    SELECT r.*, c.name as category_name, c.icon as category_icon
    FROM records r
    JOIN categories c ON r.category_id = c.id
    WHERE r.user_id = ? AND r.category_id = ?
  `;
  const params: any[] = [userId, categoryId];

  if (startDate) { sql += ' AND r.record_date >= ?'; params.push(startDate); }
  if (endDate) { sql += ' AND r.record_date <= ?'; params.push(endDate); }

  sql += ' ORDER BY r.record_date DESC, r.created_at DESC';

  const records = db.prepare(sql).all(...params);
  res.json(records);
});

export const statsRouter = router;
