import { useState, useEffect } from 'react';
import { View, Text, Input, Picker, Button, ScrollView } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { records, categories } from '../../services/api';
import './record.scss';

const TYPES = ['expense', 'income'];
const TYPE_LABELS: Record<string, string> = { expense: '支出', income: '收入' };

export default function Record() {
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categoryList, setCategoryList] = useState<any[]>([]);
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [recordList, setRecordList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkLogin();
  }, []);

  const checkLogin = () => {
    const token = Taro.getStorageSync('token');
    if (!token) {
      Taro.redirectTo({ url: '/pages/login/login' });
      return;
    }
    loadData();
  };

  const loadData = async () => {
    try {
      const [catsRes, listRes]: any[] = await Promise.all([
        categories.list(),
        records.list({ limit: 20 }),
      ]);
      setCategoryList(catsRes || []);
      setRecordList(listRes.records || listRes || []);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const handleSubmit = async () => {
    if (!amount || !categoryId) {
      Taro.showToast({ title: '请填写金额和分类', icon: 'none' });
      return;
    }
    try {
      await records.create({
        type,
        amount: parseFloat(amount),
        category_id: categoryId,
        note,
        record_date: date || new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10),
      });
      Taro.showToast({ title: '记账成功', icon: 'success' });
      setAmount('');
      setNote('');
      loadData();
    } catch (err: any) {
      Taro.showToast({ title: err.message || '记账失败', icon: 'none' });
    }
  };

  const handleDelete = async (id: string) => {
    const res = await Taro.showModal({ title: '确认删除', content: '确定要删除这条记录吗？' });
    if (!res.confirm) return;
    try {
      await records.delete(id);
      loadData();
      Taro.showToast({ title: '已删除', icon: 'success' });
    } catch (err) {
      Taro.showToast({ title: '删除失败', icon: 'none' });
    }
  };

  if (loading) {
    return <View className='loading'><Text>加载中...</Text></View>;
  }

  return (
    <View className='record-page'>
      {/* 记账表单 */}
      <View className='record-form'>
        <View className='type-switch'>
          {TYPES.map((t) => (
            <View
              key={t}
              className={`type-btn ${type === t ? 'active' : ''} ${t}`}
              onClick={() => setType(t)}
            >
              <Text>{TYPE_LABELS[t]}</Text>
            </View>
          ))}
        </View>

        <View className='amount-row'>
          <Text className='amount-symbol'>¥</Text>
          <Input
            className='amount-input'
            type='digit'
            placeholder='0.00'
            value={amount}
            onInput={(e) => setAmount(e.detail.value)}
            focus
          />
        </View>

        <Picker
          mode='selector'
          range={categoryList.filter((c: any) => !c.parent_id)}
          rangeKey='name'
          onChange={(e) => setCategoryId(categoryList[e.detail.value]?.id || '')}
        >
          <View className='picker-row'>
            <Text className='picker-label'>分类</Text>
            <Text className='picker-value'>
              {categoryList.find((c: any) => c.id === categoryId)?.name || '请选择分类'}
            </Text>
          </View>
        </Picker>

        <Input
          className='note-input'
          placeholder='备注（选填）'
          value={note}
          onInput={(e) => setNote(e.detail.value)}
        />

        <Picker mode='date' value={date} onChange={(e) => setDate(e.detail.value)}>
          <View className='picker-row'>
            <Text className='picker-label'>日期</Text>
            <Text className='picker-value'>{date || '今天'}</Text>
          </View>
        </Picker>

        <Button className='save-btn' onClick={handleSubmit}>
          保存
        </Button>
      </View>

      {/* 记录列表 */}
      <View className='record-section'>
        <Text className='section-title'>历史记录</Text>
        {recordList.length === 0 ? (
          <View className='empty'><Text>暂无记录</Text></View>
        ) : (
          recordList.map((item: any) => (
            <View key={item.id} className='record-item'>
              <View className='ri-left'>
                <Text className='ri-category'>{item.category_name || item.category_id}</Text>
                <Text className='ri-date'>{item.record_date}</Text>
              </View>
              <View className='ri-right'>
                <Text className={`ri-amount ${item.type}`}>
                  {item.type === 'income' ? '+' : '-'}¥{item.amount}
                </Text>
                <Text className='ri-delete' onClick={() => handleDelete(item.id)}>删除</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  );
}
