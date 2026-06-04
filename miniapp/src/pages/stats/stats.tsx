import { useState, useEffect } from 'react';
import { View, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { stats as statsApi } from '../../services/api';
import './stats.scss';

export default function Stats() {
  const [overview, setOverview] = useState<any>(null);
  const [monthly, setMonthly] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const now = new Date(Date.now() + 8 * 3600000);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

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
      const [overviewRes, monthlyRes]: any[] = await Promise.all([
        statsApi.overview(),
        statsApi.monthly(year, month),
      ]);
      setOverview(overviewRes);
      setMonthly(monthlyRes);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear(year - 1);
    } else {
      setMonth(month - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear(year + 1);
    } else {
      setMonth(month + 1);
    }
  };

  useEffect(() => { loadData(); }, [year, month]);

  if (loading) {
    return <View className='loading'><Text>加载中...</Text></View>;
  }

  const expenseByCat = monthly?.byCategory?.filter((c: any) => c.type === 'expense') || [];
  const totalExpense = expenseByCat.reduce((sum: number, c: any) => sum + c.total, 0) || 0;

  return (
    <View className='stats-page'>
      {/* 概览 */}
      <View className='stats-overview'>
        <View className='so-item'>
          <Text className='so-label'>月支出</Text>
          <Text className='so-value expense'>¥{overview?.totalExpense || 0}</Text>
        </View>
        <View className='so-item'>
          <Text className='so-label'>月收入</Text>
          <Text className='so-value income'>¥{overview?.totalIncome || 0}</Text>
        </View>
        <View className='so-item'>
          <Text className='so-label'>结余</Text>
          <Text className='so-value'>¥{overview?.balance || 0}</Text>
        </View>
      </View>

      {/* 月度切换 */}
      <View className='month-switch'>
        <Text className='ms-btn' onClick={prevMonth}>&lt;</Text>
        <Text className='ms-title'>{year}年{month}月</Text>
        <Text className='ms-btn' onClick={nextMonth}>&gt;</Text>
      </View>

      {/* 分类支出 */}
      <View className='cat-chart'>
        <Text className='chart-title'>分类支出</Text>
        {expenseByCat.length === 0 ? (
          <View className='empty'><Text>本月暂无支出</Text></View>
        ) : (
          expenseByCat.map((cat: any) => {
            const pct = totalExpense > 0 ? (cat.total / totalExpense * 100) : 0;
            return (
              <View key={cat.category_id} className='cat-row'>
                <View className='cat-info'>
                  <Text className='cat-name'>{cat.category_name}</Text>
                  <Text className='cat-amount'>¥{cat.total}</Text>
                </View>
                <View className='cat-bar-bg'>
                  <View className='cat-bar' style={{ width: `${pct}%` }} />
                </View>
                <Text className='cat-pct'>{pct.toFixed(1)}%</Text>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}
