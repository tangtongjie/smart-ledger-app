export default {
  pages: [
    'pages/login/login',
    'pages/index/index',
    'pages/record/record',
    'pages/stats/stats',
    'pages/mine/mine',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#4F46E5',
    navigationBarTitleText: '智能记账',
    navigationBarTextStyle: 'white',
  },
  tabBar: {
    color: '#999',
    selectedColor: '#4F46E5',
    backgroundColor: '#fff',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '首页',
        iconPath: '',
        selectedIconPath: '',
      },
      {
        pagePath: 'pages/record/record',
        text: '记账',
        iconPath: '',
        selectedIconPath: '',
      },
      {
        pagePath: 'pages/stats/stats',
        text: '统计',
        iconPath: '',
        selectedIconPath: '',
      },
      {
        pagePath: 'pages/mine/mine',
        text: '我的',
        iconPath: '',
        selectedIconPath: '',
      },
    ],
  },
};
