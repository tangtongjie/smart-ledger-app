import { Router, Request, Response } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { db } from '../../shared/db';
import { authenticate } from '../../shared/middleware/auth';
import { ValidationError, NotFoundError, ForbiddenError } from '../../shared/errors';

const router = Router();

// Get all categories for current user (system + custom)
router.get('/', authenticate, async (req: Request, res: Response) => {
  const userId = req.user!.userId;

  const categories = db.prepare(`
    SELECT c1.id, c1.name, c1.parent_id, c1.level, c1.sort_order, c1.is_system, c1.icon,
      COALESCE(c2.name, '') as parent_name
    FROM categories c1
    LEFT JOIN categories c2 ON c1.parent_id = c2.id
    WHERE c1.user_id IS NULL OR c1.user_id = ?
    ORDER BY c1.level, c1.sort_order
  `).all(userId);

  const tree = buildTree(categories);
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
  const maxSort = db.prepare(`
    SELECT COALESCE(MAX(sort_order), -1) as max_sort FROM categories
    WHERE (user_id = ? OR user_id IS NULL) AND level = ? AND (parent_id = ? OR (? IS NULL AND parent_id IS NULL))
  `).get(userId, level, parentId || null, parentId || null) as { max_sort: number };

  const sortOrder = (maxSort.max_sort + 1);

  db.prepare(
    'INSERT INTO categories (id, user_id, name, parent_id, level, sort_order, is_system, icon) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  ).run(id, userId, name, parentId || null, level, sortOrder, icon || '');

  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  res.status(201).json(category);
});

// Update custom category
router.put('/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.userId;

  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as any;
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
    db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, id);
  }
  if (sortOrder !== undefined) {
    db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?').run(sortOrder, id);
  }
  if (icon !== undefined) {
    db.prepare('UPDATE categories SET icon = ? WHERE id = ?').run(icon, id);
  }

  const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  res.json(updated);
});

// Delete custom category
router.delete('/:id', authenticate, async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user!.userId;

  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as any;
  if (!category) throw new NotFoundError('分类', id);
  if (category.is_system) throw new ForbiddenError('不能删除系统默认分类');
  if (category.user_id !== userId) throw new ForbiddenError();

  db.prepare('DELETE FROM categories WHERE parent_id = ?').run(id);
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);

  res.json({ message: '删除成功' });
});

// Reorder categories
router.put('/reorder', authenticate, async (req: Request, res: Response) => {
  const schema = z.object({
    items: z.array(z.object({ id: z.string(), sortOrder: z.number() })),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) throw new ValidationError('输入验证失败');

  const update = db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?');
  const updateMany = db.transaction((items: { id: string; sortOrder: number }[]) => {
    for (const item of items) {
      update.run(item.sortOrder, item.id);
    }
  });
  updateMany(parsed.data.items);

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
