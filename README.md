# codetiny.org（CodeTiny）

开发者小工具站。一页一个长尾词，纯前端，无后端。

## 加一个工具

1. `src/data/tools.ts` 加一条记录（slug = 长尾词，slug 就是 URL）
2. `src/components/tools/<X>.astro` 写界面（客户端脚本，别引后端）
3. `src/components/ToolPage.astro` 的 `registry` 里登记 slug → 组件
4. `npm run build` 看 `/dist/<slug>/index.html` 出没出来

## 命令

```bash
npm install
npm run dev        # 4321
npm run build      # → dist
```

## 规矩

- 纯客户端：任何输入不能发到服务器
- 一个页面只服务一个关键词，别堆同义词
- 部署：Cloudflare Pages，生产分支 `master`，push 自动构建
