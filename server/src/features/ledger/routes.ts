import { Router, Request, Response } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { query } from '../../shared/db';
import { authenticate } from '../../shared/middleware/auth';
import { ValidationError, NotFoundError } from '../../shared/errors';

const router = Router();

// Parse natural language input (smart intent recognition)
router.post('/parse', authenticate, async (req: Request, res: Response) => {
  const schema = z.object({
    text: z.string().min(1, '请输入记账内容'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  const { text } = parsed.data;
  const result = await parseNaturalLanguage(text);
  res.json(result);
});

// Create a record
router.post('/', authenticate, async (req: Request, res: Response) => {
  const schema = z.object({
    type: z.enum(['income', 'expense']),
    categoryId: z.string().min(1),
    amount: z.number().positive('金额必须大于0'),
    note: z.string().optional(),
    recordDate: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败', parsed.error.errors.map(e => ({
    field: e.path.join('.'),
    message: e.message,
  })));

  const { type, categoryId, amount, note, recordDate } = parsed.data;
  const userId = req.user!.userId;
  const id = crypto.randomUUID();
  const date = recordDate || new Date().toISOString().slice(0, 10);

  await query(`
    INSERT INTO records (id, user_id, type, category_id, amount, note, record_date)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
  `, [id, userId, type, categoryId, amount, note || '', date]);

  const result = await query(`
    SELECT r.*, c.name as category_name, c.icon as category_icon, c.parent_id,
      pc.name as parent_category_name
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.id = $1
  `, [id]);

  res.status(201).json(result.rows[0]);
});

// Get records with filters
router.get('/', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;
  const { type, startDate, endDate, categoryId, page = '1', pageSize = '20' } = req.query;

  let sql = `
    SELECT r.*, c.name as category_name, c.icon as category_icon, c.parent_id,
      pc.name as parent_category_name
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.user_id = $1
  `;
  const params: any[] = [userId];
  let paramIdx = 2;

  if (type) { sql += ` AND r.type = $${paramIdx++}`; params.push(type); }
  if (startDate) { sql += ` AND r.record_date >= $${paramIdx++}`; params.push(startDate); }
  if (endDate) { sql += ` AND r.record_date <= $${paramIdx++}`; params.push(endDate); }
  if (categoryId) { sql += ` AND r.category_id = $${paramIdx++}`; params.push(categoryId); }

  const countSql = sql.replace(/SELECT r\.\*.*FROM/, 'SELECT COUNT(*) as total FROM');
  const countResult = await query(countSql, params);
  const total = parseInt(countResult.rows[0].total);

  sql += ' ORDER BY r.record_date DESC, r.created_at DESC';
  const offset = (parseInt(page as string) - 1) * parseInt(pageSize as string);
  sql += ` LIMIT $${paramIdx++} OFFSET $${paramIdx++}`;
  params.push(parseInt(pageSize as string), offset);

  const records = await query(sql, params);
  res.json({ records: records.rows, total, page: parseInt(page as string), pageSize: parseInt(pageSize as string) });
});

// Update a record
router.put('/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.userId;

  const existingResult = await query('SELECT * FROM records WHERE id = $1 AND user_id = $2', [id, userId]);
  const existing = existingResult.rows[0];
  if (!existing) throw new NotFoundError('账单记录', id);

  const schema = z.object({
    type: z.enum(['income', 'expense']).optional(),
    categoryId: z.string().optional(),
    amount: z.number().positive().optional(),
    note: z.string().optional(),
    recordDate: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  const updates = parsed.data;
  const setClauses: string[] = [];
  const params: any[] = [];
  let paramIdx = 1;

  if (updates.type) { setClauses.push(`type = $${paramIdx++}`); params.push(updates.type); }
  if (updates.categoryId) {
    setClauses.push(`category_id = $${paramIdx++}`);
    params.push(updates.categoryId);

    // Record correction for AI learning
    if (updates.categoryId !== existing.category_id) {
      await query(
        'INSERT INTO category_corrections (id, user_id, input_text, corrected_category_id) VALUES ($1, $2, $3, $4)',
        [crypto.randomUUID(), userId, existing.note || '', updates.categoryId]
      );
    }
  }
  if (updates.amount) { setClauses.push(`amount = $${paramIdx++}`); params.push(updates.amount); }
  if (updates.note !== undefined) { setClauses.push(`note = $${paramIdx++}`); params.push(updates.note); }
  if (updates.recordDate) { setClauses.push(`record_date = $${paramIdx++}`); params.push(updates.recordDate); }

  if (setClauses.length > 0) {
    setClauses.push(`updated_at = NOW()`);
    params.push(id);
    await query(`UPDATE records SET ${setClauses.join(', ')} WHERE id = $${paramIdx}`, params);
  }

  const result = await query(`
    SELECT r.*, c.name as category_name, c.icon as category_icon, c.parent_id,
      pc.name as parent_category_name
    FROM records r
    JOIN categories c ON r.category_id = c.id
    LEFT JOIN categories pc ON c.parent_id = pc.id
    WHERE r.id = $1
  `, [id]);

  res.json(result.rows[0]);
});

// Delete a record
router.delete('/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.userId;

  const existing = await query('SELECT * FROM records WHERE id = $1 AND user_id = $2', [id, userId]);
  if (existing.rows.length === 0) throw new NotFoundError('账单记录', id);

  await query('DELETE FROM records WHERE id = $1', [id]);
  res.json({ message: '删除成功' });
});

// ============ NLP Intent Recognition Engine ============

interface ParseResult {
  type: 'income' | 'expense';
  categoryId: string;
  categoryName: string;
  amount: number;
  note: string;
  date: string;
  confidence: number;
}

async function parseNaturalLanguage(text: string): Promise<Partial<ParseResult>> {
  let type: 'income' | 'expense' = 'expense';
  let amount = 0;
  let note = text;
  let categoryId = '';
  let categoryName = '';
  let confidence = 0.8;

  // Determine income or expense
  const incomeKeywords = ['工资', '收入', '入账', '到账', '发工资', '奖金', '红包', '利息', '分红', '报销', '退款', '赚', '进账', '收到'];
  const expenseKeywords = ['花', '买', '付', '消费', '支出', '充值', '坐', '打车', '吃', '喝', '加油', '缴费', '交', '给', '花了', '用了', '付了', '买了'];

  const hasIncomeKeyword = incomeKeywords.some(k => text.includes(k));
  const hasExpenseKeyword = expenseKeywords.some(k => text.includes(k));

  if (hasIncomeKeyword && !hasExpenseKeyword) {
    type = 'income';
  } else if (hasExpenseKeyword && !hasIncomeKeyword) {
    type = 'expense';
  }

  // Extract amount
  const amountPatterns = [
    /(\d+\.?\d*)\s*[元块]/,
    /(\d+\.?\d*)\s*万/,
    /(\d+\.?\d*)\s*块钱/,
    /[花了用了付了买了]\s*(\d+\.?\d*)/,
    /(\d+\.?\d*)/,
  ];

  for (const pattern of amountPatterns) {
    const match = text.match(pattern);
    if (match) {
      amount = parseFloat(match[1]);
      if (text.includes('万')) amount *= 10000;
      break;
    }
  }

  // Match category by keywords
  const categoryKeywords: Record<string, string[]> = {
    'sys_1': ['吃', '餐', '饭', '早茶', '下午茶', '外卖', '零食', '奶茶', '咖啡', '火锅', '烧烤'],
    'sys_2': ['地铁', '公交', '出租', '打车', '滴滴', '单车', '火车', '飞机', '高铁', '出行', '坐车', '机票', '车票'],
    'sys_3': ['买', '购物', '衣服', '鞋', '日化', '数码', '手机', '电脑', '化妆'],
    'sys_4': ['房租', '水电', '物业', '网费', '装修', '维修', '电费', '水费'],
    'sys_5': ['电影', '游戏', '旅游', '健身', '运动', 'KTV', '唱歌', '聚会', '演出'],
    'sys_6': ['看病', '挂号', '门诊', '药', '体检', '医疗', '医院'],
    'sys_7': ['学费', '培训', '书', '课程', '网课'],
    'sys_8': ['工资', '月薪', '薪水', '发工资', '加班费'],
    'sys_9': ['利息', '股票', '基金', '分红', '理财', '投资'],
    'sys_10': ['红包', '报销', '退款'],
    'sys_11': ['礼物', '捐赠', '罚款'],
  };

  let bestMatch = '';
  let bestScore = 0;

  for (const [catId, keywords] of Object.entries(categoryKeywords)) {
    let score = 0;
    for (const kw of keywords) {
      if (text.includes(kw)) score += kw.length;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = catId;
    }
  }

  if (bestMatch) {
    categoryId = bestMatch;
    const catResult = await query(
      'SELECT c.*, pc.name as parent_name FROM categories c LEFT JOIN categories pc ON c.parent_id = pc.id WHERE c.id = $1',
      [bestMatch]
    );
    const cat = catResult.rows[0];
    if (cat) {
      categoryName = cat.parent_name ? `${cat.parent_name} - ${cat.name}` : cat.name;
      confidence = bestScore > 2 ? 0.9 : 0.7;
    }
  } else {
    // Default category based on type
    if (type === 'income') {
      categoryId = 'sys_8';
      categoryName = '工资';
    } else {
      categoryId = 'sys_11';
      categoryName = '其他支出';
    }
    confidence = 0.5;
  }

  // Determine date
  const today = new Date();
  let date = today.toISOString().slice(0, 10);

  if (text.includes('昨天')) {
    date = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);
  } else if (text.includes('前天')) {
    date = new Date(today.getTime() - 86400000 * 2).toISOString().slice(0, 10);
  } else if (text.includes('上周') || text.includes('上星期')) {
    date = new Date(today.getTime() - 86400000 * 7).toISOString().slice(0, 10);
  }

  return {
    type,
    categoryId,
    categoryName,
    amount,
    note: text,
    date,
    confidence,
  };
}

export const ledgerRouter = router;
