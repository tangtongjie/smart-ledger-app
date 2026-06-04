import { defineConfig } from '@tarojs/cli';

export default defineConfig({
  projectName: 'smart-ledger-miniapp',
  date: '2026-06-04',
  designWidth: 375,
  deviceRatio: {
    375: 2 / 1,
    640: 2 / 2.34,
    750: 1,
    828: 2 / 1.81,
  },
  sourceRoot: 'src',
  outputRoot: 'dist',
  plugins: ['@tarojs/plugin-framework-react'],
  defineConstants: {
    'process.env.API_BASE': JSON.stringify('https://smart-ledger-app.onrender.com/api'),
  },
  copy: {
    patterns: [],
    options: {},
  },
  framework: 'react',
  compiler: 'webpack5',
  mini: {
    postcss: {
      pxtransform: {
        enable: true,
        config: {},
      },
    },
  },
  h5: {
    publicPath: '/',
    staticDirectory: 'static',
    esnextModules: ['taro-ui'],
  },
});
