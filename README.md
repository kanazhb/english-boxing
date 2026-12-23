# 英语拳击 English Boxing

**在线试玩：https://jolly-tapioca-fd90a4.netlify.app/**

出拳学英语：屏幕上出现英文单词并自动播放发音，四个拳头是中文意思，选对了就打中对手。

- 360 个常用词，两条轨道：「常用基础」和「进阶常用」，各 9 关，每关 20 词
- 玩法：摄像头出拳（姿态识别）、键盘 Q/E/A/D、鼠标点击都可以
- 每题自动朗读单词（微软神经网络语音 Aria 美式发音预生成音频），点单词可重听
- 答错的词会更常出现，关卡解锁与星级进度保存在浏览器本地
- 界面全中文

本项目改造自开源游戏 [Kana Boxing](https://github.com/dinamika-games/kana-boxing)
（dinamika-games，MIT 许可证）：原版用来背日语假名读音，3D 拳击台、拳手、
摄像头姿态识别、关卡系统均来自原项目；本版把题库换成英文单词选中文意思，
界面改为中文，并加入单词发音。原项目许可证见 [LICENSE](LICENSE)。

## 本地运行

```bash
npm install
node scripts/prepare-assets.mjs   # 解包发音音频，下载摄像头模型（约 44MB）
npm run dev
```

发音 MP3 与关卡图以 base64 打包在 `assets-pack-*.json` 里，摄像头模型（ONNX）
构建时从原仓库下载，所以仓库里没有直接存放这些二进制文件。

## 部署（Netlify）

仓库已带 `netlify.toml`：Netlify 连上本仓库后会自动执行
`node scripts/prepare-assets.mjs && npm run build` 并发布 `dist`，
跨域隔离响应头（摄像头识别的 WASM 多线程需要）也已配好。
部署完成后把 Netlify 给的链接发给别人即可游玩；摄像头模式需要 HTTPS，
Netlify 默认就是 HTTPS。

## 许可证

MIT。原项目 © dinamika-games，见 [LICENSE](LICENSE)。
