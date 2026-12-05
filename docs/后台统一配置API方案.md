# 后台统一配置 API 方案

> 日期：2026-12-05　状态：**已实现**（DeepSeek 已配好，管理员可在后台改，改完即时生效无需重启）

## 实现结果速查

- **服务商**：DeepSeek（`https://api.deepseek.com/v1/chat/completions`，模型 `deepseek-chat`）
- **配置存储**：服务端 `ai_settings` 单行表，key 用 AES-256-GCM 加密（密钥派生自 `JWT_SECRET`），前端只回显 `sk-****后四位`
- **即时生效**：服务端每次 AI 请求都读库，不缓存；后台保存后立刻生效，**无需重启**
- **首次初始化**：`server/.env` 里配 `AI_KEY`，服务启动时若库中无 key 会自动加密写入（幂等）；也可手动跑 `AI_KEY=sk-xxx npm run seed:ai`
- **后台位置**：管理控制台 → 「AI 接口设置」（endpoint / model / key / 启用开关 / 测试连接）
- **前端**：`ai.ts` 的 6 个 AI 能力统一改走 `/api/ai/chat` 代理；失败自动降级本地规则；`/ai/status` 供页面显示「AI 驱动 / 本地模式」
- **联调验证**：登录→读配置（脱敏）→测试连接→真实对话→换 key 即时生效（假 key 立即 401、换回真 key 立即成功），全部通过
- **提醒**：`AI_KEY` 已通过对话明文传输过，配置完成后建议去 DeepSeek 后台轮换一次，再到管理后台填入新 key

## 一、现状盘点：哪些地方在调 API

### 1. 需要配 key 的：AI 大模型接口（共 6 处功能，1 个统一出口）

所有 AI 功能都收敛在 `src/ai.ts` 的 `callModel()`，配置来源是**用户自己浏览器本地**的 `sat_ai_config`（endpoint / key / model 三项）。也就是说：每个用户要在「我的 → AI 接口设置」里各填各的 key，不填就走本地规则兜底。

| # | 功能 | 页面/组件 | 调用的函数 | 说明 |
| --- | --- | --- | --- | --- |
| 1 | **AI 对话陪练** | `src/pages/AIChat.tsx` | `chatPractice` / `roleplayReply` / `guideUnknown` | 你说的「对话沟通」就是这里；含场景角色扮演、「不知道」阶梯提示（3 个 AI 入口） |
| 2 | 真题讲题 | `src/pages/Quiz.tsx` | `explainQuestion` | 三段式解析：为什么对 / 错项陷阱 / 下次技巧 |
| 3 | 费曼回讲批改 | `src/components/TeachBackCard.tsx` | `reviewTeachBack` | 孩子自己讲题，AI 只挑漏不代写 |
| 4 | 分支故事 | `src/pages/Story.tsx` | `generateBranchStory` | 选分支决定剧情，错词写进补救线 |
| 5 | 孩子出题官 | `src/pages/KidTeacher.tsx` | `checkKidQuestion` | 检查干扰项是否「像但对」 |
| 6 | 给爸妈的信 | `src/pages/ParentLetter.tsx` | `generateParentLetter` | 当前文案写「不上传服务器」，改造后需同步改文案 |

> 另有 `generateStory()` 在 `ai.ts` 里定义但**无页面调用**（遗留死代码），可顺手清理或保留。

### 2. 不需要配 key 的：另外三类调用

| 类型 | 位置 | 说明 |
| --- | --- | --- |
| 有道真人发音 | `ListenReview.tsx`、`VoiceLearn.tsx` | `dict.youdao.com/dictvoice` 公开接口，无需 key |
| vosk 语音识别 | `ListenReview.tsx`、`VoiceLearn.tsx` | 本地离线模型（约 41MB），完全不联网 |
| 自建后端 API | `src/adminApi.ts` | 登录/注册/榜单/管理，调自己的 server，不涉及外部 key |

**结论**：这次要做的「后台配 API」，本质是把上面第 1 类从「每个用户各自在浏览器填 key」改成「管理员在后台配一次，所有用户都能用」。

## 二、推荐的最终架构

```
管理员在后台填配置 ──> 服务端安全存储（key 不明文下发）
                              │
用户点任意 AI 功能 ──> 前端调用自建后端 /api/ai/chat
                              │
                    后端带上 key 调真实模型
                              │
                    失败/未配置 ──> 保留现有本地兜底
```

相比现状的关键变化：**key 只待在服务端，浏览器永远拿不到**。这样既统一管理，又避免每个用户浏览器里都存一把明文 key。

## 三、具体改动清单

### 服务端（Express，已有管理员鉴权可复用）

1. **新增配置表** `ai_settings`（单行数）：`endpoint`、`model`、`key_encrypted`、`enabled`、`updated_at`，并写幂等迁移脚本。
   - 也可先放 `.env`（`AI_ENDPOINT` / `AI_MODEL` / `AI_KEY`），改动更小但改一次要重启服务、且后台页面改不了——**二选一，建议用表**。
2. **新增路由** `server/src/routes/ai.ts`，挂到 `/api/ai`：
   - `GET /api/ai/config`：返回配置（**key 脱敏**，只回显后 4 位），仅管理员。
   - `PUT /api/ai/config`：更新配置，仅管理员，走现有 `requireAdmin` 中间件。
   - `POST /api/ai/chat`：接收 `{ system, user }`，后端注入 key 调模型，返回文本；**普通登录用户或游客都可调**（这是给所有学习者用的），带频率限制防刷。
3. **key 加密**：用服务端 `JWT_SECRET` 或独立密钥做 AES 加密后入库，接口永不返回明文。

### 前端

1. **`src/ai.ts`**：`callModel()` 从「读浏览器配置直连模型」改为「POST `/api/ai/chat`」，保留现有 6 个业务函数和本地兜底逻辑不变（改动集中、风险低）。
2. **`src/adminApi.ts`**：新增 `getAIConfig()` / `saveAIConfig()` 两个管理端接口封装。
3. **`src/pages/Admin.tsx`**：控制台加「API 设置」分区——填 endpoint、model、key，显示当前状态（已配置 / 未配置 / 最近测试时间），带「测试连接」按钮。
4. **`src/pages/Profile.tsx`**：移除用户自填 key 的输入区（改为显示「由管理员统一配置」），避免两套配置打架。
5. **`ParentLetter.tsx`**：文案里「信只在本机生成和保存，不会上传服务器」需按实际情况调整（题目内容会发给模型服务商）。

### 部署

- 后端要重新部署并跑数据库迁移（此前排行榜服务端也还没部署，可一起上）。
- 前端重新构建上传。

## 四、安全与体验要点

- **key 绝不进前端**：不写进 JS 产物、不下发浏览器、不进 git。
- **脱敏回显**：后台只显示 `sk-****373` 这类形式；留空代表不覆盖原 key。
- **失败降级**：接口超时/额度不足/未配置时，自动回本地规则，页面提示「当前为本地模式」，不打断学习。
- **频率限制**：按用户/IP 限流，避免 key 被刷爆。
- **key 已泄露**：你直接发在对话里的那把，配置好后建议去服务商后台**轮换一次**。

## 五、需要你拍板的 3 件事

1. **服务商与模型**：key 是 `sk-` 开头，是 OpenAI 官方、DeepSeek、还是其他兼容接口？对应的 endpoint 和模型名是什么？（例：`https://api.deepseek.com/v1/chat/completions` + `deepseek-chat`）
2. **配置存哪**：推荐「存数据库、后台可改」；备选「存 .env、改一次重启」。
3. **用户自填是否保留**：推荐移除（统一由后台配）；如果你想给高级用户留覆盖入口，我可以做成「后台配置为主，用户可填自己的 key 覆盖」。

确认这三点后我就按方案实现。
