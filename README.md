# 小蓝芽桌面宠物

一个小蓝芽桌面宠物：会待机、眨眼、睡觉、跳跃、摸摸、投喂，也能陪你进行 25 分钟专注。

## 下载

从 GitHub Releases 下载最新版：

https://github.com/JenjiLee/pet-buddy/releases/latest

macOS Apple Silicon 用户可以下载 `xiaolanya-mac-arm64.zip`，解压后双击 `小蓝芽.app`。

## 交互

- 单击：摸摸
- 双击：投喂
- 长按：进入或退出 25 分钟专注
- 拖拽：移动桌宠位置

## 本地开发

```bash
npm install
npm start
```

## 打包

```bash
npm run build:mac
```

产物会生成在 `dist/` 目录。
