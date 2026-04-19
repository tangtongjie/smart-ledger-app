import { useState } from 'react';

interface Props {
  onParse: (text: string) => void;
}

export default function SmartInput({ onParse }: Props) {
  const [text, setText] = useState('');

  const handleSubmit = () => {
    if (!text.trim()) return;
    onParse(text.trim());
    setText('');
  };

  const examples = [
    '我今晚坐地铁花了5块钱',
    '今天发工资了，入账15000元',
    '午饭花了28元',
    '买了一件衣服199',
    '昨天打车花了32',
  ];

  return (
    <div className="card">
      <h2 className="font-semibold text-gray-800 mb-3">智能记账</h2>
      <p className="text-xs text-gray-400 mb-3">输入自然语言，AI自动识别分类</p>

      <div className="flex gap-2">
        <input
          type="text"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSubmit()}
          className="input-field flex-1"
          placeholder="例如：午饭花了28元"
        />
        <button onClick={handleSubmit} className="btn-primary" disabled={!text.trim()}>
          记账
        </button>
      </div>

      {/* Quick examples */}
      <div className="flex flex-wrap gap-2 mt-3">
        {examples.map(ex => (
          <button
            key={ex}
            onClick={() => setText(ex)}
            className="text-xs bg-gray-50 hover:bg-gray-100 text-gray-500 px-2 py-1 rounded-full transition-colors"
          >
            {ex.length > 12 ? ex.slice(0, 12) + '...' : ex}
          </button>
        ))}
      </div>
    </div>
  );
}
