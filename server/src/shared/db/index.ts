import pg from 'pg';
import { config } from '../config';

const pool = new pg.Pool({
  connectionString: config.db.url,
  ssl: config.db.url.includes('railway') || config.db.url.includes('render') || config.db.url.includes('supabase')
    ? { rejectUnauthorized: false }
    : false,
});

pool.on('error', (err) => {
  console.error('Unexpected DB error:', err);
});

export async function query(text: string, params?: any[]) {
  const start = Date.now();
  const result = await pool.query(text, params);
  return result;
}

export async function getClient() {
  return pool.connect();
}

export async function initDatabase() {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      updated_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC')
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      parent_id TEXT,
      level INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_system INTEGER NOT NULL DEFAULT 0,
      icon TEXT DEFAULT '',
      created_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      category_id TEXT NOT NULL,
      amount DOUBLE PRECISION NOT NULL,
      note TEXT DEFAULT '',
      record_date TEXT NOT NULL,
      created_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      updated_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      period_type TEXT NOT NULL CHECK(period_type IN ('daily', 'weekly', 'monthly')),
      amount DOUBLE PRECISION NOT NULL,
      created_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      updated_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(user_id, period_type)
    );

    CREATE TABLE IF NOT EXISTS category_corrections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      input_text TEXT NOT NULL,
      corrected_category_id TEXT NOT NULL,
      created_at TEXT DEFAULT (NOW() AT TIME ZONE 'UTC'),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (corrected_category_id) REFERENCES categories(id)
    );

    CREATE INDEX IF NOT EXISTS idx_records_user_date ON records(user_id, record_date);
    CREATE INDEX IF NOT EXISTS idx_records_user_type ON records(user_id, type);
    CREATE INDEX IF NOT EXISTS idx_records_user_category ON records(user_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id);
    CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);
  `);

  await seedDefaultCategories();
}

const DEFAULT_CATEGORIES = [
  { name: '餐饮', icon: '🍜', children: ['早餐', '午餐', '晚餐', '零食饮料', '外卖'] },
  { name: '交通出行', icon: '🚗', children: ['地铁', '公交', '出租车', '共享单车', '火车/飞机'] },
  { name: '购物', icon: '🛒', children: ['衣服鞋帽', '日用品', '数码电器', '化妆品', '其他购物'] },
  { name: '居住', icon: '🏠', children: ['房租', '水电费', '物业费', '网费', '装修维修'] },
  { name: '娱乐', icon: '🎮', children: ['电影演出', '游戏', '旅游', '运动健身', '聚会'] },
  { name: '医疗', icon: '🏥', children: ['门诊', '药品', '体检', '保健'] },
  { name: '教育', icon: '📚', children: ['学费', '培训', '书籍', '网课'] },
  { name: '工资', icon: '💰', children: ['月薪', '奖金', '兼职', '加班费'] },
  { name: '投资理财', icon: '📈', children: ['利息', '股票', '基金', '分红'] },
  { name: '其他收入', icon: '🎁', children: ['红包', '报销', '退款', '其他'] },
  { name: '其他支出', icon: '📝', children: ['礼物', '捐赠', '罚款', '其他'] },
];

async function seedDefaultCategories() {
  const count = await query('SELECT COUNT(*) as count FROM categories WHERE user_id IS NULL');
  if (parseInt(count.rows[0].count) > 0) return;

  const client = await getClient();
  try {
    await client.query('BEGIN');
    for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) {
      const cat = DEFAULT_CATEGORIES[i];
      const parentId = `sys_${i + 1}`;
      await client.query(
        'INSERT INTO categories (id, name, level, sort_order, is_system, icon) VALUES ($1, $2, 1, $3, 1, $4)',
        [parentId, cat.name, i, cat.icon]
      );
      for (let j = 0; j < cat.children.length; j++) {
        await client.query(
          'INSERT INTO categories (id, name, parent_id, level, sort_order, is_system, icon) VALUES ($1, $2, $3, 2, $4, 1, $5)',
          [`sys_${i + 1}_${j + 1}`, cat.children[j], parentId, j, '']
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export { pool };
