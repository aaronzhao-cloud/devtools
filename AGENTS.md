## 项目

Astro 5 静态站，工具全部在浏览器里跑，没有后端。品牌 CodeTiny（codetiny.org）。

## 加工具的顺序

`src/data/tools.ts` 注册 → `src/components/tools/*.astro` 写界面 → `ToolPage.astro` 的 registry 登记。

- 生成/解析逻辑放 `src/lib/`，写成纯函数（不碰 DOM），方便单测
- 客户端脚本用 `<script>` + `import`，Astro 会打包
- 新页面必须自带 title（55–60 字符）+ description（140–160 字符）+ 至少 3 条 FAQ

## 命令

```bash
npm run dev -- --port 4631
npm run build
```

dev server 用后台方式跑，别占着终端。

## 禁止

- 引入需要服务端的依赖（服务器渲染、上传、数据库）
- 把用户输入发到任何第三方接口
