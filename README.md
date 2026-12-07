# 衣匣 · Wardrobe V3

极简杂志感离线个人衣橱与智能搭配 PWA（零构建，直接部署 GitHub Pages）。

```text
.
├── .nojekyll
├── index.html          # 应用骨架与弹窗视图
├── styles.css          # 杂志配色、天气微光渲染与 Apple 级物理动效
├── sw.js               # 离线缓存 Service Worker (wardrobe-shell-v3.0)
└── js/
    ├── config.js       # 配色系统、季节流转与默认配置
    ├── svg-avatar.js   # 分层穿搭人偶 SVG 引擎
    ├── db-sync.js      # IndexedDB 存储、GitHub 私有库同步与 Drive 归档
    ├── outfit-ai.js    # HSL 色彩搭配推荐、16 天预报与出行胶囊
    ├── modals.js       # 顶部垂落抽屉手势、边缘取色与表单交互
    └── app.js          # 主界面渲染、7 站环形滑页与启动入口
```

将压缩包内全部文件解压覆盖至 GitHub Pages 仓库根目录即可。
