import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../lib/api';
import type { TrendData, BreakdownItem } from '../types';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';

const COLORS = ['#22c55e', '#3b82f6', '#f97316', '#a855f7', '#ef4444', '#eab308', '#06b6d4', '#ec4899', '#84cc16', '#6366f1', '#f43f5e', '#14b8a6'];

export default function StatsPage() {
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trendData, setTrendData] = useState<TrendData[]>([]);
  const [breakdownData, setBreakdownData] = useState<BreakdownItem[]>([]);
  const [breakdownTotal, setBreakdownTotal] = useState(0);
  const [viewType, setViewType] = useState<'expense' | 'income'>('expense');
  const [drillDown, setDrillDown] = useState<BreakdownItem | null>(null);
  const [drillRecords, setDrillRecords] = useState<any[]>([]);

  const loadTrend = useCallback(async () => {
    try {
      const params = new URLSearchParams({ startDate, endDate, period });
      const data = await apiClient.get<TrendData[]>(`/stats/trend?${params}`);
      setTrendData(data);
    } catch {}
  }, [startDate, endDate, period]);

  const loadBreakdown = useCallback(async () => {
    try {
      const params = new URLSearchParams({ startDate, endDate, type: viewType });
      const res = await apiClient.get<{ data: BreakdownItem[]; total: number }>(`/stats/breakdown?${params}`);
      setBreakdownData(res.data);
      setBreakdownTotal(res.total);
    } catch {}
  }, [startDate, endDate, viewType]);

  useEffect(() => { loadTrend(); }, [loadTrend]);
  useEffect(() => { loadBreakdown(); }, [loadBreakdown]);

  const handleDrillDown = async (item: BreakdownItem) => {
    setDrillDown(item);
    try {
      const params = new URLSearchParams({ categoryId: item.category_id, startDate, endDate });
      const records = await apiClient.get<any[]>(`/stats/category-records?${params}`);
      setDrillRecords(records);
    } catch {}
  };

  // Quick date range buttons
  const quickRanges = [
    { label: '近7天', days: 7 },
    { label: '近30天', days: 30 },
    { label: '近3月', days: 90 },
    { label: '近1年', days: 365 },
  ];

  const setQuickRange = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-gray-800">统计分析</h1>

      {/* Date Range */}
      <div className="card space-y-3">
        <div className="flex gap-2 flex-wrap">
          {quickRanges.map(r => (
            <button
              key={r.days}
              onClick={() => setQuickRange(r.days)}
              className="text-xs bg-gray-50 hover:bg-primary-50 text-gray-600 hover:text-primary-600 px-3 py-1.5 rounded-full transition-colors"
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="input-field text-sm flex-1" />
          <span className="self-center text-gray-400">-</span>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="input-field text-sm flex-1" />
        </div>
      </div>

      {/* Trend Chart */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800">收支趋势</h2>
          <div className="flex gap-1">
            <button onClick={() => setPeriod('daily')} className={`text-xs px-2 py-1 rounded ${period === 'daily' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}>按日</button>
            <button onClick={() => setPeriod('monthly')} className={`text-xs px-2 py-1 rounded ${period === 'monthly' ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-600'}`}>按月</button>
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="period" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value: number) => `¥${value.toFixed(2)}`} />
              <Legend />
              <Bar dataKey="income" name="收入" fill="#22c55e" radius={[2, 2, 0, 0]} />
              <Bar dataKey="expense" name="支出" fill="#ef4444" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800">分类占比</h2>
          <div className="flex gap-1">
            <button onClick={() => setViewType('expense')} className={`text-xs px-2 py-1 rounded ${viewType === 'expense' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-600'}`}>支出</button>
            <button onClick={() => setViewType('income')} className={`text-xs px-2 py-1 rounded ${viewType === 'income' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600'}`}>收入</button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          {/* Pie chart */}
          <div className="h-52 w-52 mx-auto sm:mx-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={breakdownData}
                  dataKey="total"
                  nameKey="category_name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  innerRadius={40}
                  onClick={handleDrillDown}
                  style={{ cursor: 'pointer' }}
                >
                  {breakdownData.map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => `¥${value.toFixed(2)}`} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend list */}
          <div className="flex-1 space-y-2 max-h-52 overflow-y-auto">
            {breakdownData.map((item, idx) => (
              <button
                key={item.category_id}
                onClick={() => handleDrillDown(item)}
                className="w-full flex items-center justify-between text-left hover:bg-gray-50 p-1.5 rounded-lg transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  <span className="text-sm text-gray-700">{item.category_icon} {item.parent_category_name ? `${item.parent_category_name} · ` : ''}{item.category_name}</span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-medium text-gray-800">¥{item.total.toFixed(2)}</span>
                  <span className="text-xs text-gray-400 ml-1">{item.percentage}%</span>
                </div>
              </button>
            ))}
            <div className="border-t pt-2 mt-2 flex justify-between">
              <span className="text-sm font-medium text-gray-600">合计</span>
              <span className="text-sm font-bold text-gray-800">¥{breakdownTotal.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Drill-down modal */}
      {drillDown && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setDrillDown(null)}>
          <div className="bg-white rounded-xl p-6 w-full max-w-md max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-2">
              {drillDown.parent_category_name ? `${drillDown.parent_category_name} · ` : ''}{drillDown.category_name}
            </h3>
            <p className="text-sm text-gray-500 mb-4">共 ¥{drillDown.total.toFixed(2)} · {drillDown.count}笔</p>

            {drillRecords.length > 0 ? (
              <div className="space-y-2">
                {drillRecords.map((r: any) => (
                  <div key={r.id} className="flex justify-between py-2 border-b border-gray-50">
                    <div>
                      <p className="text-sm text-gray-800">{r.note || '无备注'}</p>
                      <p className="text-xs text-gray-400">{r.record_date}</p>
                    </div>
                    <span className="text-sm font-medium text-red-500">¥{r.amount.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-400">加载中...</p>
            )}

            <button onClick={() => setDrillDown(null)} className="btn-secondary w-full mt-4">关闭</button>
          </div>
        </div>
      )}
    </div>
  );
}
