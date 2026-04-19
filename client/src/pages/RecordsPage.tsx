import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../lib/api';
import type { PaginatedRecords, Category } from '../types';

export default function RecordsPage() {
  const [data, setData] = useState<PaginatedRecords | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<string>('');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [page, setPage] = useState(1);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (type) params.set('type', type);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('page', page.toString());
      params.set('pageSize', '20');

      const res = await apiClient.get<PaginatedRecords>(`/records?${params}`);
      setData(res);
    } catch (err) {
      console.error('Failed to load records:', err);
    } finally {
      setLoading(false);
    }
  }, [type, startDate, endDate, page]);

  const loadCategories = useCallback(async () => {
    try {
      const cats = await apiClient.get<Category[]>('/categories');
      setCategories(cats);
    } catch {}
  }, []);

  useEffect(() => { loadRecords(); }, [loadRecords]);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这条记录吗？')) return;
    try {
      await apiClient.delete(`/records/${id}`);
      await loadRecords();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-800">账单明细</h1>

      {/* Filters */}
      <div className="card space-y-3">
        <div className="flex gap-2">
          <button onClick={() => setType('')} className={`px-3 py-1.5 rounded-lg text-sm ${!type ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}>全部</button>
          <button onClick={() => setType('expense')} className={`px-3 py-1.5 rounded-lg text-sm ${type === 'expense' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-600'}`}>支出</button>
          <button onClick={() => setType('income')} className={`px-3 py-1.5 rounded-lg text-sm ${type === 'income' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600'}`}>收入</button>
        </div>
        <div className="flex gap-2">
          <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setPage(1); }} className="input-field text-sm flex-1" />
          <span className="self-center text-gray-400">-</span>
          <input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setPage(1); }} className="input-field text-sm flex-1" />
        </div>
      </div>

      {/* Records List */}
      {loading ? (
        <div className="flex justify-center py-10"><div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div></div>
      ) : data?.records && data.records.length > 0 ? (
        <div className="space-y-2">
          {data.records.map(r => (
            <div key={r.id} className="card flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{r.category_icon || (r.type === 'income' ? '💵' : '💸')}</span>
                <div>
                  <p className="text-sm font-medium text-gray-800">
                    {r.parent_category_name ? `${r.parent_category_name} · ` : ''}{r.category_name}
                  </p>
                  <p className="text-xs text-gray-400">{r.record_date} {r.note && `· ${r.note.slice(0, 30)}`}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`font-semibold text-sm ${r.type === 'income' ? 'text-green-500' : 'text-red-500'}`}>
                  {r.type === 'income' ? '+' : '-'}¥{r.amount.toFixed(2)}
                </span>
                <button onClick={() => handleDelete(r.id)} className="text-gray-300 hover:text-red-400 transition-colors text-sm">✕</button>
              </div>
            </div>
          ))}

          {/* Pagination */}
          {data.total > data.pageSize && (
            <div className="flex justify-center gap-2 mt-4">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="btn-secondary text-sm px-3 py-1"
              >
                上一页
              </button>
              <span className="self-center text-sm text-gray-500">{page} / {Math.ceil(data.total / data.pageSize)}</span>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={page >= Math.ceil(data.total / data.pageSize)}
                className="btn-secondary text-sm px-3 py-1"
              >
                下一页
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="card text-center py-10 text-gray-400">
          <p className="text-3xl mb-2">📭</p>
          <p>暂无记录</p>
        </div>
      )}
    </div>
  );
}
