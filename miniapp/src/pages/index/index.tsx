import { useState, useEffect } from 'react';
import { View, Text, ScrollView } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { records, stats } from '../../services/api';
import './index.scss';

export default function Index() {
  const [overview, setOverview] = useState<any>(null);
  const [list, setList] = useState<any[]>([]);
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
      const [statsRes, listRes]: any[] = await Promise.all([
        stats.overview(),
        records.list({ limit: 10 }),
      ]);
      setOverview(statsRes);
      setList(listRes.records || listRes || []);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const goRecord = () => {
    Taro.switchTab({ url: '/pages/record/record' });
  };

  if (loading) {
    return <View className='loading'><Text>加载中...</Text></View>;
  }

  return (
    <View className='index-page'>
      {/* 概览卡片 */}
      <View className='overview-card'>
        <View className='overview-top'>
          <View className='ov-item'>
            <Text className='ov-label'>本月支出</Text>
            <Text className='ov-value expense'>¥{overview?.totalExpense || 0}</Text>
          </View>
          <View className='ov-divider' />
          <View className='ov-item'>
            <Text className='ov-label'>本月收入</Text>
            <Text className='ov-value income'>¥{overview?.totalIncome || 0}</Text>
          </View>
        </View>
        <View className='overview-bottom'>
          <Text className='ov-balance-label'>本月结余</Text>
          <Text className='ov-balance'>¥{overview?.balance || 0}</Text>
        </View>
      </View>

      {/* 快捷入口 */}
      <View className='quick-actions'>
        <View className='action-item' onClick={goRecord}>
          <Text className='action-icon'>📝</Text>
          <Text className='action-text'>记一笔</Text>
        </View>
        <View className='action-item' onClick={() => Taro.switchTab({ url: '/pages/stats/stats' })}>
          <Text className='action-icon'>📊</Text>
          <Text className='action-text'>统计</Text>
        </View>
      </View>

      {/* 最近记录 */}
      <View className='section'>
        <View className='section-header'>
          <Text className='section-title'>最近记录</Text>
          <Text className='section-more' onClick={() => Taro.switchTab({ url: '/pages/record/record' })}>
            全部 &gt;
          </Text>
        </View>
        {list.length === 0 ? (
          <View className='empty'>
            <Text className='empty-icon'>📋</Text>
            <Text className='empty-text'>暂无记录，快去记一笔吧</Text>
          </View>
        ) : (
          <ScrollView className='record-list' scrollY>
            {list.map((item: any) => (
              <View key={item.id} className='record-item'>
                <View className='ri-left'>
                  <Text className='ri-category'>{item.category_name || item.category_id}</Text>
                  <Text className='ri-date'>{item.record_date}</Text>
                </View>
                <View className='ri-right'>
                  <Text className={`ri-amount ${item.type}`}>
                    {item.type === 'income' ? '+' : '-'}¥{item.amount}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
}
