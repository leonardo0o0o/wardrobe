# 衣匣 · Wardrobe V3

极简杂志感离线个人衣橱 PWA（零构建，直接上传 GitHub Pages 即可使用）。

## 目录结构

- `.nojekyll`：关闭 GitHub Pages Jekyll 解析
- `index.html` / `styles.css` / `sw.js`：页面骨架、杂志主题样式与离线缓存（`wardrobe-shell-v3`）
- `js/config.js`：5 套手工配色、随季节流转与天气微光
- `js/svg-avatar.js`：极简分层人偶与衣物剪影引擎
- `js/db-sync.js`：IndexedDB 本地存储、GitHub 私有库同步与 Google Drive 月度归档
- `js/outfit-ai.js`：HSL 色轮搭配、16 天天气预报、胶囊行李与吃灰盲盒
- `js/modals.js`：顶部/底部双形态抽屉、手势收起、边缘漫水取色与表单交互
- `js/app.js`：5 大主界面、7 站环形左右滑页、虚拟化渲染与启动入口
