import { useState } from 'react';
import { View, Input, Button, Text } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { auth } from '../../services/api';
import './login.scss';

export default function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!email || !password) {
      Taro.showToast({ title: '请填写完整信息', icon: 'none' });
      return;
    }
    if (!isLogin && !username) {
      Taro.showToast({ title: '请输入用户名', icon: 'none' });
      return;
    }
    
    setLoading(true);
    try {
      const res: any = isLogin 
        ? await auth.login(email, password)
        : await auth.register(username, email, password);
      
      Taro.setStorageSync('token', res.token);
      Taro.setStorageSync('user', JSON.stringify(res.user));
      Taro.showToast({ title: isLogin ? '登录成功' : '注册成功', icon: 'success' });
      setTimeout(() => Taro.switchTab({ url: '/pages/index/index' }), 1000);
    } catch (err: any) {
      Taro.showToast({ title: err.message || '操作失败', icon: 'none' });
    }
    setLoading(false);
  };

  return (
    <View className='login-page'>
      <View className='login-header'>
        <Text className='login-title'>💰</Text>
        <Text className='login-subtitle'>Smart Ledger 智能记账</Text>
      </View>

      <View className='login-tabs'>
        <View className={`tab ${isLogin ? 'active' : ''}`} onClick={() => setIsLogin(true)}>
          <Text>登录</Text>
        </View>
        <View className={`tab ${!isLogin ? 'active' : ''}`} onClick={() => setIsLogin(false)}>
          <Text>注册</Text>
        </View>
      </View>

      <View className='login-form'>
        {!isLogin && (
          <Input
            className='input'
            placeholder='用户名'
            value={username}
            onInput={(e) => setUsername(e.detail.value)}
          />
        )}
        <Input
          className='input'
          placeholder='邮箱'
          type='text'
          value={email}
          onInput={(e) => setEmail(e.detail.value)}
        />
        <Input
          className='input'
          placeholder='密码'
          password
          value={password}
          onInput={(e) => setPassword(e.detail.value)}
        />
        <Button className='submit-btn' loading={loading} onClick={handleSubmit}>
          {isLogin ? '登录' : '注册'}
        </Button>
      </View>
    </View>
  );
}
