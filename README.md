# 普通圣诞树

> 我就希望每个人每一天都是普通幸福的一天。
>
> —— 小亿

[打开普通圣诞树](https://xiaoyi-tree.pages.dev/)　·　[原入口](https://twinkle-christmas-tree.seatlink-lab-c2af1e.workers.dev/)　·　[保存首页二维码](docs/qr.png)　·　[读这 36 句话和原著出处](docs/reading.md)

![挂着九幅圣诞插图的金色圣诞树](docs/tree.jpg)

## 给朋友做一棵树

点「添加照片」，选 1 到 30 张照片，再点「点亮圣诞树」。拖动树身可以旋转，轻点就能展开照片。选「分享」会生成专属链接和二维码，朋友打开就能看。链接可选 1 天、7 天或 30 天有效。

右上角的音符可以播放或暂停 Mariah Carey 的《All I Want for Christmas Is You》。点雪花让它下雪，点右下角的小亿，读一句从书里选给你的话。

| 开启手势后 | 你会看到 |
| --- | --- |
| 张开手掌 | 照片展开 |
| 握拳 | 照片重新聚成圣诞树 |
| 用食指对准照片，等金框出现，再用拇指和食指捏合 | 照片放大，松手收回 |
| 竖起食指半秒 | 抽一张金色卡片，点出处可查看原文 |
| 比一次 ✌️ | 开始飘雪，放下手再比一次就会停雪 |

不打开摄像头也可以用鼠标或触屏操作。

## 照片和分享

首页只用九张圣诞插图。你选择的照片先在浏览器内缩放，生成分享时才会加密上传。摄像头画面在本机处理。拿到完整链接或二维码的人都能看见分享的照片，转发前请确认收件人。

要提前撤销分享，请用当时的浏览器回到生成链接时的网站，打开「分享记录」。两个入口使用同一份相册，撤销和到期对两个入口都生效。已经保存的照片、截图和 HTML 文件会留在接收人的设备上。

## 本地运行

使用 Node.js 22 或更新版本和 npm。在仓库根目录运行以下命令。

```sh
npm ci
npm test
npm run dev
```

打开终端显示的本地地址。开发命令会初始化本地 D1 数据库。测试覆盖默认图集、卡片出处、独立 HTML 和音乐分段播放。

运行 `npm run build` 会生成 `public/` 下的网站和独立文件 `portable.html`。第一次构建会下载手势模型并校验内容。断网构建时，可以提前把同一份 [MediaPipe 模型](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) 放到 `hand-assets/hand_landmarker.task`。手势模型与运行时由网站提供，摄像头画面只在本机处理。

## 音乐

这个仓库包含播放器和分段播放代码。默认使用普通圣诞树网站的在线音乐，原录音没有放进 Git 历史。使用自己的音乐时，把可使用的 MP3 放到 `static/music/christmas.mp3`，并在 `app/ambience.js` 和 `app/template.html` 更新曲目信息。构建会把本地音频复制到站点，并嵌入独立 HTML 供离线播放。

## 部署自己的站点

1. 使用 Cloudflare 账号执行 `npx wrangler login`，运行 `npx wrangler d1 create twinkle-tree-shares` 创建数据库。
2. 在 `wrangler.jsonc` 里填入新库的 ID，设置自己的 Worker 名称与限流命名空间。全零的数据库 ID 是占位值。仓库不包含生产环境的登录凭据、数据库内容或用户分享记录。
3. 用 `npx wrangler d1 execute DB --remote --file=schema.sql` 初始化新库。把 `SITE` 环境变量设为自己的 HTTPS 源地址，末尾不加斜线。独立 HTML 用它访问分享服务、手势资源和未嵌入的音乐。
4. 准备好站点音乐，更新 `app/reading.json` 中指向本站的影印页链接。运行 `npm run deploy`，先测试再部署。网站首页地址变化后，重新生成首页二维码。

### 可选的 Pages 入口

朋友扫码时，Pages 会先加载精简的分享页。浏览器向当前网址请求照片，Pages 通过服务绑定读取原 Worker 上的相册。两个入口使用相同的到期时间和撤销状态。照片和完整分享链接都不属于构建产物。

要启用这个入口，请把 `pages/wrangler.jsonc` 中的项目名和 `TREE` 绑定改为自己的 Pages 项目名和 Worker 名称。在同一个 Cloudflare 账户下创建对应的 Pages 项目，再在仓库根目录运行以下命令。

```sh
npm run build
node pages/build.mjs
cd pages
npx wrangler pages deploy dist --branch=main
```

## 文件位置

- `app/` 包含界面、渲染、交互、照片处理和分享逻辑。
- `app/reading.json` 保存 36 段文字及其出处。中文作品为原文摘录，外文作品为节译。
- `demo/` 只放首页插图和金色卡片纹理。替换默认插图时，请先确认所有图片可以公开，再更新测试中的图集校验值。
- `prepare-hands.mjs` 从锁定的 npm 依赖和已校验的模型准备浏览器手势识别资源。
- `static/wang-zhenyi.pdf` 节选了[《金陵丛书》影印本](https://upload.wikimedia.org/wikipedia/commons/f/f0/NLC511-01056073-66895_%E9%87%91%E9%99%B5%E5%8F%A2%E6%9B%B8%28%E4%B8%81%E9%9B%86%29%C2%B7%E5%BE%B7%E9%A2%A8%E4%BA%AD%E9%9B%86%3B%E9%87%91%E9%99%B5%E5%8F%A2%E6%9B%B8%28%E4%B8%81%E9%9B%86%29%C2%B7%E5%B9%B3%E5%8F%94%E8%A9%A9%E5%AD%98.pdf#page=5)中王贞仪的自序。
- `worker.mjs` 和 `audio-range.mjs` 负责分享服务、过期清理和音频分段响应。

字体和手势组件的许可文件随资源保留。录音和文献的权利归各自权利人所有。
