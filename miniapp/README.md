# Smart Ledger 微信小程序

基于 Taro 4 + React 开发的智能记账微信小程序。

## 开发步骤

### 1. 安装依赖
```bash
cd miniapp
npm install
```

### 2. 开发模式
```bash
npm run dev:weapp
```

### 3. 在微信开发者工具中打开
- 打开「微信开发者工具」
- 导入项目，选择 `miniapp/dist` 目录
- AppID 使用你自己的（或测试号）

### 4. 正式发布前需要做的事

1. 在微信公众平台注册小程序账号
2. 替换 `project.config.json` 中的 `appid` 为真实 AppID
3. 在微信公众平台配置服务器域名白名单：
   - request 合法域名：`https://smart-ledger-app.onrender.com`
4. 在 `src/services/api.ts` 中确认 API 地址

### 5. 构建生产版本
```bash
npm run build:weapp
```

然后在微信开发者工具中点击「上传」提交审核。
