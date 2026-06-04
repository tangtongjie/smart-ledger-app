import { useState, useEffect } from 'react';
import { View, Text, Button } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { stats } from '../../services/api';
import './mine.scss';

export default function Mine() {
  const [user, setUser] = useState<any>(null);
  const [budgets, setBudgets] = useState<any[]>([]);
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
    const userStr = Taro.getStorageSync('user');
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    loadData();
  };

  const loadData = async () => {
    try {
      const budRes: any = await stats.budgets();
      setBudgets(budRes || []);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const handleLogout = () => {
    Taro.showModal({
      title: '退出登录',
      content: '确定要退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          Taro.removeStorageSync('token');
          Taro.removeStorageSync('user');
          Taro.redirectTo({ url: '/pages/login/login' });
        }
      },
    });
  };

  if (loading) {
    return <View className='loading'><Text>加载中...</Text></View>;
  }

  return (
    <View className='mine-page'>
      {/* 用户信息 */}
      <View className='user-card'>
        <View className='avatar'>👤</View>
        <Text className='username'>{user?.username || '用户'}</Text>
        <Text className='email'>{user?.email || ''}</Text>
      </View>

      {/* 预算 */}
      <View className='budget-section'>
        <Text className='section-title'>预算设置</Text>
        {['daily', 'weekly', 'monthly'].map((period) => {
          const bud = budgets.find((b: any) => b.period_type === period);
          return (
            <View key={period} className='budget-row' onClick={async () => {
              const res = await Taro.showModal({
                title: `设置${period === 'daily' ? '每日' : period === 'weekly' ? '每周' : '每月'}预算`,
                editable: true,
                placeholderText: String(bud?.amount || ''),
              });
            }}>
              <Text className='budget-label'>
                {period === 'daily' ? '每日预算' : period === 'weekly' ? '每周预算' : '每月预算'}
              </Text>
              <Text className='budget-value'>¥{bud?.amount || '未设'}</Text>
            </View>
          );
        })}
      </View>

      {/* 退出 */}
      <View className='logout-section'>
        <Button className='logout-btn' onClick={handleLogout}>
          退出登录
        </Button>
      </View>
    </View>
  );
}
