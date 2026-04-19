import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../lib/api';
import type { Category } from '../types';

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newParentId, setNewParentId] = useState<string | null>(null);
  const [newIcon, setNewIcon] = useState('');

  const loadCategories = useCallback(async () => {
    try {
      const data = await apiClient.get<Category[]>('/categories');
      setCategories(data);
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadCategories(); }, [loadCategories]);

  const handleAdd = async () => {
    if (!newName.trim()) return;
    try {
      await apiClient.post('/categories', { name: newName.trim(), parentId: newParentId, icon: newIcon });
      setNewName('');
      setNewParentId(null);
      setNewIcon('');
      setShowAdd(false);
      await loadCategories();
    } catch (err) {
      console.error('Add category failed:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除此分类吗？相关子分类也会被删除。')) return;
    try {
      await apiClient.delete(`/categories/${id}`);
      await loadCategories();
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-20"><div className="w-8 h-8 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div></div>;
  }

  const l1Categories = categories.filter(c => c.level === 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-800">分类管理</h1>
        <button onClick={() => setShowAdd(true)} className="btn-primary text-sm py-2">+ 新增分类</button>
      </div>

      {/* Category List */}
      <div className="space-y-2">
        {l1Categories.map(cat => (
          <div key={cat.id} className="card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">{cat.icon || '📁'}</span>
                <span className="font-medium text-gray-800">{cat.name}</span>
                {cat.is_system ? (
                  <span className="text-xs bg-gray-100 text-gray-400 px-1.5 py-0.5 rounded">系统</span>
                ) : (
                  <button onClick={() => handleDelete(cat.id)} className="text-xs text-red-400 hover:text-red-600">删除</button>
                )}
              </div>
              <span className="text-xs text-gray-400">{cat.children.length}个子分类</span>
            </div>
            {cat.children.length > 0 && (
              <div className="mt-2 ml-8 flex flex-wrap gap-1.5">
                {cat.children.map(sub => (
                  <span key={sub.id} className="inline-flex items-center gap-1 text-xs bg-gray-50 text-gray-600 px-2 py-1 rounded-full">
                    {sub.name}
                    {!sub.is_system && (
                      <button onClick={() => handleDelete(sub.id)} className="text-gray-300 hover:text-red-400">✕</button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Add Category Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-xl p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-lg mb-4">新增分类</h3>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">上级分类</label>
                <select
                  value={newParentId || ''}
                  onChange={e => setNewParentId(e.target.value || null)}
                  className="input-field"
                >
                  <option value="">作为一级分类</option>
                  {l1Categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">分类名称</label>
                <input
                  type="text"
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className="input-field"
                  placeholder="例如：养宠、恋爱基金"
                  maxLength={20}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">图标</label>
                <input
                  type="text"
                  value={newIcon}
                  onChange={e => setNewIcon(e.target.value)}
                  className="input-field"
                  placeholder="输入emoji，如🐶"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-4">
              <button onClick={() => setShowAdd(false)} className="btn-secondary flex-1">取消</button>
              <button onClick={handleAdd} className="btn-primary flex-1" disabled={!newName.trim()}>添加</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
