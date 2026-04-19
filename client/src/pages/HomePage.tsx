import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../lib/api';
import type { DashboardData, ParseResult, Category, Record } from '../types';
import SmartInput from '../components/ledger/SmartInput';
import ConfirmRecord from '../components/ledger/ConfirmRecord';

export default function HomePage() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [budgetModal, setBudgetModal] = useState<{ show: boolean; type: 'daily' | 'weekly' | 'monthly' } | null>(null);
  const [budgetAmount, setBudgetAmount] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [dash, cats] = await Promise.all([
        apiClient.get<DashboardData>('/stats/dashboard'),
        apiClient.get<Category[]>('/categories'),
      ]);
      setDashboard(dash);
      setCategories(cats);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleParse = async (text: string) => {
    try {
      const result = await apiClient.post<ParseResult>('/records/parse', { text });
      setParseResult(result);
      setShowConfirm(true);
    } catch (err) {
      console.error('Parse failed:', err);
    }
  };

  const handleConfirm = async (data: { type: string; categoryId: string; amount: number; note: string; recordDate: string }) => {
    try {
      await apiClient.post('/records', data);
      setShowConfirm(false);
      setParseResult(null);
      await loadData();
    } catch (err) {
      console.error('Create record failed:', err);
    }
  };

  const handleSetBudget = async () => {
    if (!budgetModal || !budgetAmount) return;
    try {
      await apiClient.post('/stats/budgets', { periodType: budgetModal.type, amount: parseFloat(budgetAmount) });
      setBudgetModal(null);
      setBudgetAmount('');
      await loadData();
    } catch (err) {
      console.error('Set budget failed:', err);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div></div>;
  }

  const periodLabels: { [key: string]: string } = { daily: '每日', weekly: '每周', monthly: '每月' };

  return (
    <div className="space-y-4">
      {/* Budget Goals */}
      <section className="card">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-800">预算目标</h2>
          <button onClick={() => setBudgetModal({ show: true, type: 'monthly' })} className="text-xs text-primary-600 hover:text-primary-700">+ 设置预算</button>
        </div>

        {dashboard?.budgets && dashboard.budgets.length > 0 ? (
          <div className="space-y-3">
            {dashboard.budgets.map(b => (
              <div key={b.id}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600">{periodLabels[b.period_type]}预算</span>
                  <span className={b.percentage >= 100 ? 'text-red-500 font-medium' : 'text-gray-800'}>
                    ¥{b.spent.toFixed(2)} / ¥{b.amount.toFixed(2)}
                  </span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2.5">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${b.percentage >= 100 ? 'bg-red-500' : b.percentage >= 80 ? 'bg-yellow-500' : 'bg-primary-500'}`}
                    style={{ width: `${Math.min(100, b.percentage)}%` }}
                  />
                </div>
                {b.percentage >= 80 && (
                  <p className={`text-xs mt-1 ${b.percentage >= 100 ? 'text-red-500' : 'text-yellow-600'}`}>
                    {b.percentage >= 100 ? '⚠️ 已超出预算！' : '💡 已使用80%以上，注意控制支出'}
                  </p>
                )}
                {b.percentage < 80 && b.percentage > 0 && (
                  <p className="text-xs mt-1 text-primary-600">💡 还剩¥{b.remaining.toFixed(2)}可用</p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400">暂未设置预算，点击右上角设置</p>
        )}
      </section>

      {/* Today / Month Summary */}
      <section className="grid grid-cols-2 gap-3">
        <div className="card text-center">
          <p className="text-xs text-gray-500 mb-1">今日支出</p>
          <p className="text-xl font-bold text-red-500">¥{dashboard?.today?.expense?.toFixed(2) || '0.00'}</p>
          <p className="text-xs text-green-500 mt-1">收入 ¥{dashboard?.today?.income?.toFixed(2) || '0.00'}</p>
        </div>
        <div className="card text-center">
          <p className="text-xs text-gray-500 mb-1">本月支出</p>
          <p className="text-xl font-bold text-red-500">¥{dashboard?.month?.expense?.toFixed(2) || '0.00'}</p>
          <p className="text-xs text-green-500 mt-1">收入 ¥{dashboard?.month?.income?.toFixed(2) || '0.00'}</p>
        </div>
      </section>

      {/* Smart Input */}
      <section>
        <SmartInput onParse={handleParse} />
      </section>

      {/* Confirm Record Modal */}
      {showConfirm && parseResult && (
        <ConfirmRecord
          parseResult={parseResult}
          categories={categories}
          onConfirm={handleConfirm}
          onCancel={() => { setShowConfirm(false); setParseResult(null); }}
        />
      )}

      {/* Recent Records */}
      <section className="card">
        <h2 className="font-semibold text-gray-800 mb-3">最近记录</h2>
        {dashboard?.recentRecords && dashboard.recentRecords.length > 0 ? (
          <div className="space-y-2">
            {dashboard.recentRecords.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{r.category_icon || (r.type === 'income' ? '💵' : '💸')}</span>
                  <div>
                    <p className="text-sm font-medium text-gray-800">{r.category_name}</p>
                    <p className="text-xs text-gray-400">{r.record_date} {r.note && `· ${r.note.slice(0, 20)}`}</p>
                  </div>
                </div>
                <span className={`font-semibold text-sm ${r.type === 'income' ? 'text-green-500' : 'text-red-500'}`}>
                  {r.type === 'income' ? '+' : '-'}¥{r.amount.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-400 text-center py-4">暂无记录，试试智能输入吧</p>
        )}
      </section>

      {/* Budget Modal */}
      {budgetModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setBudgetModal(null)}>
          <div className="bg-white rounded-xl p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">设置{periodLabels[budgetModal.type]}预算</h3>
            <div className="flex gap-2 mb-4">
              {(['daily', 'weekly', 'monthly'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setBudgetModal({ show: true, type: t })}
                  className={`px-3 py-1.5 rounded-lg text-sm ${budgetModal.type === t ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}
                >
                  {periodLabels[t]}
                </button>
              ))}
            </div>
            <input
              type="number"
              value={budgetAmount}
              onChange={e => setBudgetAmount(e.target.value)}
              className="input-field mb-4"
              placeholder="输入预算金额"
              min="0"
              step="0.01"
            />
            <div className="flex gap-2">
              <button onClick={() => setBudgetModal(null)} className="btn-secondary flex-1">取消</button>
              <button onClick={handleSetBudget} className="btn-primary flex-1" disabled={!budgetAmount}>确定</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
