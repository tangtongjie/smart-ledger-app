import initSqlJs, { Database as SqlJsDatabase } from 'sql.js';
import path from 'path';
import fs from 'fs';
import { config } from '../config';

let db: SqlJsDatabase;
let dbPath: string;

export function getDb() {
  return db;
}

export async function initDatabase() {
  // Load WASM binary directly - most reliable across environments
  // Try multiple possible paths for the wasm file
  const possiblePaths = [
    path.join(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.join(__dirname, '../../../node_modules/sql.js/dist/sql-wasm.wasm'),
  ];

  let wasmBinary: Buffer | undefined;
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      wasmBinary = fs.readFileSync(p);
      break;
    }
  }

  if (!wasmBinary) {
    throw new Error('Could not find sql-wasm.wasm in any expected location');
  }

  const SQL = await initSqlJs({ wasmBinary });

  dbPath = config.db.path;
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', '+8 hours')),
      updated_at TEXT DEFAULT (datetime('now', '+8 hours'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      parent_id TEXT,
      level INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_system INTEGER NOT NULL DEFAULT 0,
      icon TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now', '+8 hours')),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      category_id TEXT NOT NULL,
      amount REAL NOT NULL,
      note TEXT DEFAULT '',
      record_date TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', '+8 hours')),
      updated_at TEXT DEFAULT (datetime('now', '+8 hours')),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      period_type TEXT NOT NULL CHECK(period_type IN ('daily', 'weekly', 'monthly')),
      amount REAL NOT NULL,
      created_at TEXT DEFAULT (datetime('now', '+8 hours')),
      updated_at TEXT DEFAULT (datetime('now', '+8 hours')),
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(user_id, period_type)
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS category_corrections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      input_text TEXT NOT NULL,
      corrected_category_id TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now', '+8 hours')),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (corrected_category_id) REFERENCES categories(id)
    );
  `);

  db.run('CREATE INDEX IF NOT EXISTS idx_records_user_date ON records(user_id, record_date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_records_user_type ON records(user_id, type)');
  db.run('CREATE INDEX IF NOT EXISTS idx_records_user_category ON records(user_id, category_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_categories_user ON categories(user_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id)');

  seedDefaultCategories();
  saveDb();
}

// Save database to disk
export function saveDb() {
  if (!db || !dbPath) return;
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

// Helper: run a query that modifies data and save
export function run(sql: string, params?: any[]) {
  if (params && params.length > 0) {
    db.run(sql, params);
  } else {
    db.run(sql);
  }
  saveDb();
}

// Helper: get a single row
export function get(sql: string, ...params: any[]): any | undefined {
  const stmt = db.prepare(sql);
  if (params.length > 0) {
    stmt.bind(params);
  }
  if (stmt.step()) {
    const row = stmt.getAsObject();
    stmt.free();
    return row;
  }
  stmt.free();
  return undefined;
}

// Helper: get all rows
export function all(sql: string, ...params: any[]): any[] {
  const stmt = db.prepare(sql);
  if (params.length > 0) {
    stmt.bind(params);
  }
  const rows: any[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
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

function seedDefaultCategories() {
  const count = get('SELECT COUNT(*) as count FROM categories WHERE user_id IS NULL') as { count: number };
  if (count.count > 0) return;

  for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) {
    const cat = DEFAULT_CATEGORIES[i];
    const parentId = `sys_${i + 1}`;
    run('INSERT INTO categories (id, name, level, sort_order, is_system, icon) VALUES (?, ?, 1, ?, 1, ?)', [parentId, cat.name, i, cat.icon]);
    for (let j = 0; j < cat.children.length; j++) {
      run('INSERT INTO categories (id, name, parent_id, level, sort_order, is_system, icon) VALUES (?, ?, ?, 2, ?, 1, ?)', [`sys_${i + 1}_${j + 1}`, cat.children[j], parentId, j, '']);
    }
  }
}

export { db };
