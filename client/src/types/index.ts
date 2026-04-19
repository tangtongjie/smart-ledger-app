export interface User {
  id: string;
  username: string;
  email: string;
  createdAt?: string;
}

export interface Category {
  id: string;
  name: string;
  parent_id: string | null;
  parent_name?: string;
  level: number;
  sort_order: number;
  is_system: number;
  icon: string;
  children: Category[];
}

export interface Record {
  id: string;
  user_id: string;
  type: 'income' | 'expense';
  category_id: string;
  category_name: string;
  category_icon: string;
  parent_id?: string;
  parent_category_name?: string;
  amount: number;
  note: string;
  record_date: string;
  created_at: string;
  updated_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  period_type: 'daily' | 'weekly' | 'monthly';
  amount: number;
  spent: number;
  remaining: number;
  percentage: number;
}

export interface DashboardData {
  today: { income: number; expense: number };
  month: { income: number; expense: number };
  budgets: Budget[];
  recentRecords: Record[];
}

export interface ParseResult {
  type: 'income' | 'expense';
  categoryId: string;
  categoryName: string;
  amount: number;
  note: string;
  date: string;
  confidence: number;
}

export interface TrendData {
  period: string;
  income: number;
  expense: number;
}

export interface BreakdownItem {
  category_id: string;
  category_name: string;
  category_icon: string;
  parent_id: string | null;
  parent_category_name: string | null;
  total: number;
  count: number;
  percentage: number;
}

export interface PaginatedRecords {
  records: Record[];
  total: number;
  page: number;
  pageSize: number;
}
