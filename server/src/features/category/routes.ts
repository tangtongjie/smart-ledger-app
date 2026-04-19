import { Router, Request, Response } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { query } from '../../shared/db';
import { authenticate } from '../../shared/middleware/auth';
import { ValidationError, NotFoundError, ForbiddenError } from '../../shared/errors';

const router = Router();

// Get all categories for current user (system + custom)
router.get('/', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;

  const result = await query(`
    SELECT c1.id, c1.name, c1.parent_id, c1.level, c1.sort_order, c1.is_system, c1.icon,
      COALESCE(c2.name, '') as parent_name
    FROM categories c1
    LEFT JOIN categories c2 ON c1.parent_id = c2.id
    WHERE c1.user_id IS NULL OR c1.user_id = $1
    ORDER BY c1.level, c1.sort_order
  `, [userId]);

  const tree = buildTree(result.rows);
  res.json(tree);
});

// Create custom category
router.post('/', authenticate, async (req: Request, res: Response) => {
  const schema = z.object({
    name: z.string().min(1, '分类名称不能为空').max(20, '分类名称最多20个字符'),
    parentId: z.string().nullable().optional(),
    icon: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  const { name, parentId, icon } = parsed.data;
  const userId = req.user!.userId;
  const id = crypto.randomUUID();

  const level = parentId ? 2 : 1;
  const maxSort = await query(`
    SELECT COALESCE(MAX(sort_order), -1) as max_sort FROM categories
    WHERE (user_id = $1 OR user_id IS NULL) AND level = $2 AND (parent_id = $3 OR ($4 IS NULL AND parent_id IS NULL))
  `, [userId, level, parentId || null, parentId || null]);

  const sortOrder = (parseInt(maxSort.rows[0]?.max_sort ?? '-1') + 1);

  await query(
    'INSERT INTO categories (id, user_id, name, parent_id, level, sort_order, is_system, icon) VALUES ($1, $2, $3, $4, $5, $6, 0, $7)',
    [id, userId, name, parentId || null, level, sortOrder, icon || '']
  );

  const result = await query('SELECT * FROM categories WHERE id = $1', [id]);
  res.status(201).json(result.rows[0]);
});

// Update custom category
router.put('/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.userId;

  const catResult = await query('SELECT * FROM categories WHERE id = $1', [id]);
  const category = catResult.rows[0];
  if (!category) throw new NotFoundError('分类', id);
  if (category.is_system) throw new ForbiddenError('不能修改系统默认分类');
  if (category.user_id !== userId) throw new ForbiddenError();

  const schema = z.object({
    name: z.string().min(1).max(20).optional(),
    sortOrder: z.number().optional(),
    icon: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  const { name, sortOrder, icon } = parsed.data;
  if (name) {
    await query('UPDATE categories SET name = $1 WHERE id = $2', [name, id]);
  }
  if (sortOrder !== undefined) {
    await query('UPDATE categories SET sort_order = $1 WHERE id = $2', [sortOrder, id]);
  }
  if (icon !== undefined) {
    await query('UPDATE categories SET icon = $1 WHERE id = $2', [icon, id]);
  }

  const updated = await query('SELECT * FROM categories WHERE id = $1', [id]);
  res.json(updated.rows[0]);
});

// Delete custom category
router.delete('/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.userId;

  const catResult = await query('SELECT * FROM categories WHERE id = $1', [id]);
  const category = catResult.rows[0];
  if (!category) throw new NotFoundError('分类', id);
  if (category.is_system) throw new ForbiddenError('不能删除系统默认分类');
  if (category.user_id !== userId) throw new ForbiddenError();

  await query('DELETE FROM categories WHERE parent_id = $1', [id]);
  await query('DELETE FROM categories WHERE id = $1', [id]);

  res.json({ message: '删除成功' });
});

// Reorder categories
router.put('/reorder', authenticate, async (req: Request, res: Response) => {
  const schema = z.object({
    items: z.array(z.object({ id: z.string(), sortOrder: z.number() })),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  for (const item of parsed.data.items) {
    await query('UPDATE categories SET sort_order = $1 WHERE id = $2', [item.sortOrder, item.id]);
  }

  res.json({ message: '排序已更新' });
});

function buildTree(categories: any[]) {
  const map = new Map<string, any>();
  const roots: any[] = [];

  for (const cat of categories) {
    map.set(cat.id, { ...cat, children: [] });
  }

  for (const cat of categories) {
    const node = map.get(cat.id)!;
    if (cat.parent_id && map.has(cat.parent_id)) {
      map.get(cat.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export const categoryRouter = router;
