import { useState } from 'react';
import type { ParseResult, Category } from '../../types';

interface Props {
  parseResult: ParseResult;
  categories: Category[];
  onConfirm: (data: { type: string; categoryId: string; amount: number; note: string; recordDate: string }) => void;
  onCancel: () => void;
}

export default function ConfirmRecord({ parseResult, categories, onConfirm, onCancel }: Props) {
  const [type, setType] = useState(parseResult.type);
  const [categoryId, setCategoryId] = useState(parseResult.categoryId);
  const [amount, setAmount] = useState(parseResult.amount.toString());
  const [note, setNote] = useState(parseResult.note);
  const [date, setDate] = useState(parseResult.date);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [expandedParent, setExpandedParent] = useState<string | null>(null);

  const filteredCategories = categories.filter(c => {
    if (c.level === 1) return true;
    return false;
  });

  const getSubCategories = (parentId: string) => {
    const parent = categories.find(c => c.id === parentId);
    return parent?.children || [];
  };

  const handleConfirm = () => {
    onConfirm({
      type,
      categoryId,
      amount: parseFloat(amount),
      note,
      recordDate: date,
    });
  };

  const currentCategory = categories.find(c => c.id === categoryId);
  const currentParent = currentCategory?.parent_id ? categories.find(c => c.id === currentCategory.parent_id) : null;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center" onClick={onCancel}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl p-6 w-full max-w-md max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h3 className="font-semibold text-lg mb-4">确认记账</h3>

        {/* Confidence indicator */}
        {parseResult.confidence < 0.8 && (
          <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-yellow-700 text-sm">
            💡 AI识别置信度较低，请确认分类是否正确
          </div>
        )}

        {/* Type toggle */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">类型</label>
          <div className="flex gap-2">
            <button
              onClick={() => setType('expense')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${type === 'expense' ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              支出
            </button>
            <button
              onClick={() => setType('income')}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${type === 'income' ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-600'}`}
            >
              收入
            </button>
          </div>
        </div>

        {/* Amount */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">金额</label>
          <input
            type="number"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            className="input-field text-xl font-bold"
            min="0"
            step="0.01"
          />
        </div>

        {/* Category */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">分类</label>
          <button
            onClick={() => setShowCategoryPicker(!showCategoryPicker)}
            className="input-field text-left flex items-center justify-between"
          >
            <span>
              {currentParent ? `${currentParent.name} - ` : ''}{currentCategory?.name || '选择分类'}
            </span>
            <span className="text-gray-400">▼</span>
          </button>

          {showCategoryPicker && (
            <div className="mt-2 border border-gray-200 rounded-lg p-3 max-h-48 overflow-y-auto bg-gray-50">
              {filteredCategories.map(cat => (
                <div key={cat.id} className="mb-2">
                  <button
                    onClick={() => {
                      const subs = getSubCategories(cat.id);
                      if (subs.length === 0) {
                        // No sub-categories: select directly
                        setCategoryId(cat.id);
                        setShowCategoryPicker(false);
                        setExpandedParent(null);
                      } else {
                        // Has sub-categories: expand/collapse
                        setExpandedParent(expandedParent === cat.id ? null : cat.id);
                      }
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-white transition-colors ${expandedParent === cat.id ? 'bg-white font-medium text-primary-600' : 'text-gray-700'}`}
                  >
                    {cat.icon} {cat.name}
                  </button>
                  {getSubCategories(cat.id).length > 0 && expandedParent === cat.id && (
                    <div className="ml-6 mt-1 space-y-1">
                      {getSubCategories(cat.id).map(sub => (
                        <button
                          key={sub.id}
                          onClick={() => { setCategoryId(sub.id); setShowCategoryPicker(false); setExpandedParent(null); }}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-white transition-colors ${categoryId === sub.id ? 'bg-white font-medium text-primary-600' : 'text-gray-500'}`}
                        >
                          {sub.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Date */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">日期</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="input-field"
          />
        </div>

        {/* Note */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
          <input
            type="text"
            value={note}
            onChange={e => setNote(e.target.value)}
            className="input-field"
            placeholder="可选备注"
          />
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <button onClick={onCancel} className="btn-secondary flex-1">取消</button>
          <button onClick={handleConfirm} className="btn-primary flex-1" disabled={!amount || parseFloat(amount) <= 0}>
            确认记账
          </button>
        </div>
      </div>
    </div>
  );
}
