# 衣匣 · Wardrobe (v18)

纯离线极简衣橱管理 PWA：记录单品、追踪 CPW、识别吃灰衣物、天气与人偶穿搭工作室、买前冷静期愿望单搭配试穿，以及 GitHub 私有库双向同步与 Google 云盘月度归档。

## 目录结构

```text
.
├── index.html          # 页面骨架与弹窗结构
├── styles.css          # 浅色纸感 / 深色暖炭主题与全部样式
├── sw.js               # 离线 Service Worker（断网可秒开）
├── README.md           # 说明文档
└── js/
    ├── config.js       # 常量、色系、工具函数、全局状态、主题与图片压缩
    ├── svg-avatar.js   # 50 套男士廓形、8 款发型、极简人偶与手绘引擎
    ├── db-sync.js      # IndexedDB、GitHub 双向同步、Google 云盘归档、导入导出
    ├── outfit-ai.js    # Open-Meteo 天气、温度智能推荐、每日打卡与愿望单试穿
    └── app.js          # 各 Tab 局部渲染、弹窗交互、液态动效与状态保活
```

## GitHub Pages 傻瓜部署（零构建）

1. 将本目录下所有文件直接上传（或推送）到你的 GitHub Pages 仓库根目录（覆盖原有 `index.html` 即可，手机和电脑原有本地 IndexedDB 数据完全保留）。
2. 在仓库 **Settings → Pages** 中确认 Source 为 `Deploy from a branch`、分支选 `main`、目录选 `/ (root)`。
3. 等待约 30 秒刷新网址即可生效；`sw.js` 会自动缓存全部静态资源，之后断网也能直接从手机桌面图标打开。

## 分享给朋友

直接把你的 GitHub Pages 网址发给朋友即可：所有衣物、穿搭记录与同步 Token 均保存在各自浏览器的本地 IndexedDB 中，数据完全隔离，不配置云同步也能零门槛纯离线使用。
