import { Router, Request, Response } from 'express';
import { query } from '../../shared/db';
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
  const monthResult = await query(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
    FROM records WHERE user_id = $1 AND record_date >= $2 AND record_date <= $3
  `, [userId, monthStart, today]);

  // Today summary
  const todayResult = await query(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
    FROM records WHERE user_id = $1 AND record_date = $2
  `, [userId, today]);

  const monthStats = monthResult.rows[0];
  const todayStats = todayResult.rows[0];

  // Budgets
  const budgetsResult = await query('SELECT * FROM budgets WHERE user_id = $1', [userId]);
  const budgets = budgetsResult.rows;

  // Recent records
  const recentResult = await query(`
    SELECT r.*, c.name as category_name, c.icon as category_icon, c.parent_id,
      pc.name as parent_category_name
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.user_id = $1
    ORDER BY r.record_date DESC, r.created_at DESC
    LIMIT 5
  `, [userId]);

  // Calculate budget progress
  const budgetProgress = [];
  for (const b of budgets) {
    let spent = 0;
    if (b.period_type === 'daily') {
      const r = await query("SELECT COALESCE(SUM(amount), 0) as total FROM records WHERE user_id = $1 AND type = 'expense' AND record_date = $2", [userId, today]);
      spent = parseFloat(r.rows[0].total);
    } else if (b.period_type === 'weekly') {
      const weekStart = new Date();
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const r = await query("SELECT COALESCE(SUM(amount), 0) as total FROM records WHERE user_id = $1 AND type = 'expense' AND record_date >= $2", [userId, weekStart.toISOString().slice(0, 10)]);
      spent = parseFloat(r.rows[0].total);
    } else if (b.period_type === 'monthly') {
      spent = parseFloat(monthStats.expense);
    }
    budgetProgress.push({
      ...b,
      spent,
      remaining: Math.max(0, parseFloat(b.amount) - spent),
      percentage: parseFloat(b.amount) > 0 ? Math.min(100, Math.round((spent / parseFloat(b.amount)) * 100)) : 0,
    });
  }

  res.json({
    today: { income: parseFloat(todayStats.income), expense: parseFloat(todayStats.expense) },
    month: { income: parseFloat(monthStats.income), expense: parseFloat(monthStats.expense) },
    budgets: budgetProgress,
    recentRecords: recentResult.rows,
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

  await query(`
    INSERT INTO budgets (id, user_id, period_type, amount)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT(user_id, period_type) DO UPDATE SET amount = EXCLUDED.amount, updated_at = NOW()
  `, [id, userId, periodType, amount]);

  const budget = await query('SELECT * FROM budgets WHERE user_id = $1 AND period_type = $2', [userId, periodType]);
  res.status(201).json(budget.rows[0]);
});

router.put('/budgets/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { amount } = req.body;
  if (!amount || amount <= 0) throw new ValidationError('预算金额必须大于0');

  await query('UPDATE budgets SET amount = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3', [amount, id, req.user!.userId]);

  const budget = await query('SELECT * FROM budgets WHERE id = $1', [id]);
  res.json(budget.rows[0]);
});

router.delete('/budgets/:id', authenticate, async (req: Request, res: Response) => {
  await query('DELETE FROM budgets WHERE id = $1 AND user_id = $2', [req.params.id, req.user!.userId]);
  res.json({ message: '删除成功' });
});

// Trend chart data
router.get('/trend', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { startDate, endDate, period = 'daily' } = req.query;

  if (!startDate || !endDate) throw new ValidationError('请提供起止日期');

  if (period === 'monthly') {
    const data = await query(`
      SELECT TO_CHAR(record_date::date, 'YYYY-MM') as period,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
      FROM records
      WHERE user_id = $1 AND record_date >= $2 AND record_date <= $3
      GROUP BY TO_CHAR(record_date::date, 'YYYY-MM')
      ORDER BY period
    `, [userId, startDate, endDate]);
    res.json(data.rows);
  } else {
    const data = await query(`
      SELECT record_date as period,
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense
      FROM records
      WHERE user_id = $1 AND record_date >= $2 AND record_date <= $3
      GROUP BY record_date
      ORDER BY period
    `, [userId, startDate, endDate]);
    res.json(data.rows);
  }
});

// Category breakdown (pie chart)
router.get('/breakdown', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { startDate, endDate, type = 'expense' } = req.query;

  if (!startDate || !endDate) throw new ValidationError('请提供起止日期');

  const dataResult = await query(`
    SELECT c.id as category_id, c.name as category_name, c.icon as category_icon,
      c.parent_id, pc.name as parent_category_name,
      SUM(r.amount) as total,
      COUNT(r.id) as count
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.user_id = $1 AND r.type = $2 AND r.record_date >= $3 AND r.record_date <= $4
    GROUP BY c.id
    ORDER BY total DESC
  `, [userId, type, startDate, endDate]);

  const totalAmount = dataResult.rows.reduce((sum: number, d: any) => sum + parseFloat(d.total), 0);
  const dataWithPercentage = dataResult.rows.map((d: any) => ({
    ...d,
    total: parseFloat(d.total),
    percentage: totalAmount > 0 ? Math.round((parseFloat(d.total) / totalAmount) * 10000) / 100 : 0,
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
    WHERE r.user_id = $1 AND r.category_id = $2
  `;
  const params: any[] = [userId, categoryId];
  let paramIdx = 3;

  if (startDate) { sql += ` AND r.record_date >= $${paramIdx++}`; params.push(startDate); }
  if (endDate) { sql += ` AND r.record_date <= $${paramIdx++}`; params.push(endDate); }

  sql += ' ORDER BY r.record_date DESC, r.created_at DESC';

  const records = await query(sql, params);
  res.json(records.rows);
});

export const statsRouter = router;
