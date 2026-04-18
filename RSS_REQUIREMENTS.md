# RSS订阅数据采集系统 - 需求文档

---

## 一、项目概述

### 1.1 项目定位

RSS订阅加规则解析方案是整个数据采集体系中**技术门槛最低、实现周期最短**的基础渠道，特别适合资源有限的初创项目或个人开发者快速验证业务可行性。

**核心优势：**
- 规范化数据接口（标题、摘要、发布时间、原始链接）
- 目标网站服务器主动推送，对目标站点压力小
- 被封禁风险低
- 技术实现复杂度低

**局限性：**
- 国内政府网站RSS覆盖率不足30%
- 内容更新存在数小时延迟
- 需与其他采集方案配合使用

### 1.2 架构定位

本系统作为OPC政策资讯采集体系的**基础渠道层**，与其他数据采集方式（如搜索引擎监控、社交媒体监控）配合，实现更全面的数据覆盖。

### 1.3 技术栈变更说明

| 变更项 | 原方案 | 新方案 | 变更原因 |
|--------|--------|--------|----------|
| 数据库 | MySQL | PostgreSQL | 更适合复杂查询、GIS支持、成本低 |
| 采集语言 | Python | Go | 高并发、更轻量、易部署 |
| 定时任务 | APScheduler | Go cron | 统一语言栈，简化部署 |

---

## 二、系统架构图

### 2.1 整体架构

```
┌────────────────────────────────────────────────────────────────────────┐
│                      OPC数据采集体系 - 完整架构                         │
├────────────────────────────────────────────────────────────────────────┤
│                                                                        │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │                      数据采集层 (Collection)                     │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │   │
│  │  │ RSS订阅监控   │  │ 搜索引擎监控  │  │ 社交媒体监控  │        │   │
│  │  │ (本系统)     │  │              │  │              │        │   │
│  │  └──────────────┘  └──────────────┘  └──────────────┘        │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                  │                                    │
│                                  ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │                      数据处理层 (Processing)                     │   │
│  │  内容解析  ·  数据去重  ·  内容过滤  ·  规则匹配  ·  格式标准化   │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                  │                                    │
│                                  ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │                      数据存储层 (Storage)                         │   │
│  │  PostgreSQL  ·  MongoDB  ·  Redis                             │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                  │                                    │
│                                  ▼                                    │
│  ┌────────────────────────────────────────────────────────────────┐   │
│  │                      应用服务层 (Application)                    │   │
│  │  REST API  ·  WebSocket  ·  管理后台  ·  数据看板                 │   │
│  └────────────────────────────────────────────────────────────────┘   │
│                                                                        │
└────────────────────────────────────────────────────────────────────────┘
```

### 2.2 本系统内部架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                          应用服务层                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │
│  │   Web UI    │  │  REST API   │  │  Admin API  │  │  Monitor    │  │
│  │  (管理后台)  │  │  (查询接口)  │  │  (管理接口)  │  │  (监控)     │  │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘  │
├─────────────────────────────────────────────────────────────────────┤
│                          数据处理层                                   │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  │
│  │  RSS解析器  │  │ 内容处理器  │  │ 规则引擎   │  │ 数据标准化  │  │
│  │  gfeedparser│ │ HTML清洗/   │  │关键词/正则 │  │ 日期/编码   │  │
│  │             │  │ 特殊字符    │  │ 邻近匹配   │  │ 归一化      │  │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘  │
├─────────────────────────────────────────────────────────────────────┤
│                          数据采集层                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │
│  │ 定时调度器  │  │ 订阅源管理  │  │ 健康度监控  │                 │
│  │ Go cron     │  │ 配置/状态   │  │ 错误计数/告警│                 │
│  └─────────────┘  └─────────────┘  └─────────────┘                 │
├─────────────────────────────────────────────────────────────────────┤
│                          数据存储层                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                  │
│  │ PostgreSQL  │  │   MongoDB   │  │   Redis    │                  │
│  │ 元数据/配置 │  │ 原始XML/正文│  │ 热点数据缓存│                  │
│  └─────────────┘  └─────────────┘  └─────────────┘                  │
└─────────────────────────────────────────────────────────────────────┘
                              ▲
                              │
                    ┌─────────┴─────────┐
                    │   RSS订阅源        │
                    │ 政府网站/科技媒体   │
                    │ 微信公众号(RSSHub) │
                    └───────────────────┘
```

---

## 三、技术栈选型

| 层次 | 组件 | 技术选型 | 说明 |
|------|------|----------|------|
| **语言** | Go | Go 1.21+ | 高并发、易部署 |
| **Web框架** | Go | Gin / Echo | 高性能HTTP框架 |
| **数据库** | 关系型 | PostgreSQL 15+ | 元数据存储 |
| **文档存储** | 文档型 | MongoDB | 原始内容存储 |
| **缓存** | KV缓存 | Redis | 热点数据缓存 |
| **RSS解析** | 解析库 | gfeedparser / 自研 | RSS/Atom解析 |
| **ORM** | 数据库抽象 | GORM | Go ORM库 |
| **定时任务** | 定时任务 | Go cron | 内嵌定时调度 |
| **前端** | 管理界面 | Vue3 + Element Plus | 订阅源管理UI |

---

## 四、模块设计

### 4.1 项目结构

```
rss_collector/
├── cmd/
│   └── collector/              # 采集器入口
│       └── main.go
│
├── internal/
│   ├── config/                  # 配置模块
│   │   └── config.go
│   │
│   ├── collector/               # 采集层
│   │   ├── fetcher.go          # RSS抓取器
│   │   ├── parser.go           # RSS解析器
│   │   ├── cleaner.go          # HTML清洗器
│   │   └── scheduler.go        # 定时调度器
│   │
│   ├── processor/              # 处理层
│   │   ├── rule_engine.go      # 规则引擎
│   │   ├── keyword_matcher.go  # 关键词匹配器
│   │   ├── scorer.go           # 相关性评分器
│   │   └── normalizer.go       # 数据标准化
│   │
│   ├── storage/                # 存储层
│   │   ├── models.go           # 数据模型
│   │   ├── article_repo.go     # 文章仓储
│   │   ├── source_repo.go      # 订阅源仓储
│   │   └── rule_repo.go        # 规则仓储
│   │
│   ├── service/                # 服务层
│   │   ├── source_service.go   # 订阅源管理服务
│   │   ├── article_service.go  # 文章查询服务
│   │   └── stats_service.go    # 统计服务
│   │
│   └── monitor/                 # 监控模块
│       └── health.go            # 健康度监控
│
├── api/                         # API层
│   ├── router.go               # 路由总览
│   ├── sources.go               # 订阅源API
│   ├── articles.go              # 文章API
│   └── rules.go                 # 规则API
│
├── pkg/
│   ├── database/                # 数据库连接
│   │   ├── postgres.go
│   │   └── mongodb.go
│   └── cache/                   # Redis缓存
│       └── redis.go
│
├── scripts/
│   ├── init_db.sql             # 数据库初始化SQL
│   └── seed_data.sql           # 初始化数据
│
├── admin/                       # 管理后台
│   ├── index.html
│   └── src/
│       ├── main.js
│       ├── App.vue
│       ├── views/
│       │   ├── SourceManage.vue
│       │   ├── RuleManage.vue
│       │   └── Dashboard.vue
│       └── api/
│           └── index.js
│
├── go.mod
├── go.sum
├── .env.example
└── README.md
```

### 4.2 核心模块职责

| 模块 | 职责 | 关键函数/类型 |
|------|------|---------------|
| **scheduler** | 定时任务调度 | `StartScheduler()`, `FetchAllSources()` |
| **fetcher** | HTTP请求管理 | `Fetch()`, 超时/重试处理 |
| **parser** | RSS XML解析 | `ParseFeed()`, `Article` |
| **cleaner** | HTML标签清理 | `CleanHTML()` |
| **rule_engine** | 规则匹配执行 | `Match()`, `MatchResult` |
| **scorer** | 相关性评分 | `CalculateScore()` |
| **article_repo** | 文章CRUD | `Create()`, `Search()` |
| **source_repo** | 订阅源CRUD | `Create()`, `Update()` |

---

## 五、数据模型

### 5.1 PostgreSQL表结构

```sql
-- 订阅源配置表 rss_sources
CREATE TABLE rss_sources (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL COMMENT '订阅源名称',
    url             VARCHAR(500) NOT NULL UNIQUE COMMENT 'RSS地址',
    website_url     VARCHAR(500) COMMENT '原始网站地址',
    category        VARCHAR(50) DEFAULT 'general' COMMENT '分类：government/media/industry',
    priority        INT DEFAULT 5 CHECK (priority BETWEEN 1 AND 10) COMMENT '优先级1-10，数字越大优先级越高',
    update_interval INT DEFAULT 3600 COMMENT '更新间隔秒数',
    status          SMALLINT DEFAULT 1 COMMENT '状态：0禁用1启用',
    last_fetch_time TIMESTAMP COMMENT '上次抓取时间',
    last_item_time  TIMESTAMP COMMENT '最新条目时间',
    error_count     INT DEFAULT 0 COMMENT '连续错误次数',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_rss_sources_status_priority ON rss_sources(status, priority);
CREATE INDEX idx_rss_sources_last_fetch ON rss_sources(last_fetch_time);

-- 文章内容表 articles
CREATE TABLE articles (
    id              SERIAL PRIMARY KEY,
    title           VARCHAR(500) NOT NULL COMMENT '文章标题',
    summary         TEXT COMMENT '文章摘要',
    content         TEXT COMMENT '正文内容',
    url             VARCHAR(500) NOT NULL UNIQUE COMMENT '原始链接',
    source_id       INT NOT NULL REFERENCES rss_sources(id) ON DELETE CASCADE,
    author          VARCHAR(100) COMMENT '作者',
    published_at    TIMESTAMP COMMENT '发布时间',
    fetched_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP COMMENT '抓取时间',
    relevance_score INT DEFAULT 0 COMMENT '相关性评分',
    tags            VARCHAR(500) COMMENT '标签，多个用逗号分隔',
    status          SMALLINT DEFAULT 1 COMMENT '状态：0待审核1已发布2已下架',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_articles_published ON articles(published_at);
CREATE INDEX idx_articles_relevance ON articles(relevance_score);
CREATE INDEX idx_articles_source_status ON articles(source_id, status);

-- 关键词规则表 keyword_rules
CREATE TABLE keyword_rules (
    id                  SERIAL PRIMARY KEY,
    keyword             VARCHAR(100) NOT NULL COMMENT '关键词或正则表达式',
    match_type          VARCHAR(20) DEFAULT 'contains' CHECK (match_type IN ('exact', 'contains', 'regex', 'proximity'))
                        COMMENT '匹配类型：精确/包含/正则/邻近',
    category            VARCHAR(50) COMMENT '关联分类标签',
    weight              INT DEFAULT 1 COMMENT '匹配权重分数',
    proximity_distance  INT DEFAULT 50 COMMENT '邻近匹配距离（字符数）',
    proximity_keywords  VARCHAR(500) COMMENT '邻近匹配的另一关键词',
    status              SMALLINT DEFAULT 1 COMMENT '状态：0禁用1启用',
    created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_keyword_rules_match_type ON keyword_rules(match_type);
CREATE INDEX idx_keyword_rules_category ON keyword_rules(category);

-- 规则组配置表 rule_groups
CREATE TABLE rule_groups (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(100) NOT NULL COMMENT '规则组名称',
    description     VARCHAR(500) COMMENT '规则组描述',
    rules           JSONB COMMENT '包含的规则ID列表',
    min_score       INT DEFAULT 0 COMMENT '触发该规则组的最低分数',
    action          VARCHAR(20) DEFAULT 'include' CHECK (action IN ('include', 'exclude', 'tag'))
                    COMMENT '匹配后的动作：包含/排除/打标签',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 采集日志表 fetch_logs
CREATE TABLE fetch_logs (
    id              SERIAL PRIMARY KEY,
    source_id       INT REFERENCES rss_sources(id) ON DELETE SET NULL,
    fetch_time      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    item_count      INT DEFAULT 0 COMMENT '获取条目数',
    new_count       INT DEFAULT 0 COMMENT '新增条目数',
    duration_ms     INT COMMENT '执行时长毫秒',
    status          SMALLINT COMMENT '状态：0失败1成功',
    error_message   TEXT COMMENT '错误信息'
);

CREATE INDEX idx_fetch_logs_fetch_time ON fetch_logs(fetch_time);
CREATE INDEX idx_fetch_logs_source_time ON fetch_logs(source_id, fetch_time);
```

### 5.2 领域模型

```
                    ┌──────────────────┐
                    │   RssSource      │
                    │ - id             │
                    │ - name           │
                    │ - url            │
                    │ - category       │
                    │ - priority       │
                    │ - status         │
                    └────────┬─────────┘
                             │ 1:N
                             ▼
                    ┌──────────────────┐
                    │     Article      │
                    │ - id             │
                    │ - title          │
                    │ - summary        │
                    │ - content        │
                    │ - url            │
                    │ - relevanceScore │
                    │ - tags           │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │  KeywordRule     │
                    │ - keyword        │
                    │ - matchType      │
                    │ - weight         │
                    │ - category       │
                    └──────────────────┘
```

---

## 六、订阅源规划

### 6.1 政府官方订阅源

| 来源 | RSS地址 | 优先级 | 更新间隔 |
|------|---------|--------|----------|
| 国务院政策文件库 | https://www.gov.cn/zhengce/rss.htm | 10 | 4小时 |
| 工业和信息化部 | https://www.miit.gov.cn/rss/index.htm | 9 | 4小时 |
| 杭州市人民政府 | https://www.hangzhou.gov.cn/rss.htm | 8 | 4小时 |
| 深圳市人民政府 | https://www.sz.gov.cn/rss.htm | 8 | 4小时 |
| 上海市人民政府 | https://www.shanghai.gov.cn/rss.htm | 8 | 4小时 |

### 6.2 科技媒体订阅源

| 来源 | RSS地址 | 优先级 | 更新间隔 |
|------|---------|--------|----------|
| 创业邦 | https://www.cyzone.cn/rss/ | 6 | 2小时 |
| 虎嗅网 | https://www.huxiu.com/rss/ | 5 | 2小时 |
| 极客公园 | https://www.geekpark.net/rss | 5 | 2小时 |
| 36氪 | https://36kr.com/feed | 6 | 1小时 |

### 6.3 微信公众号RSS化方案

由于微信平台封闭性，需通过间接方案获取：

| 方案 | 说明 | 适用场景 |
|------|------|----------|
| **即刻APP** | 公众号追踪功能，RSS输出 | 快速集成，免费易用 |
| **RSSHub自建** | 开源项目，为公众号生成RSS | 需要技术部署，内容可控 |

---

## 七、规则引擎设计

### 7.1 匹配类型

| 类型 | 说明 | 示例 |
|------|------|------|
| `exact` | 精确匹配 | `"OPC"` 完全等于 |
| `contains` | 包含匹配 | `"创业"` 出现在任意位置 |
| `regex` | 正则匹配 | `"关于.{0,30}的通知"` |
| `proximity` | 邻近匹配 | `"人工智能"`与`"创业"`在50字符内 |

### 7.2 评分规则

```
总分 = Σ(关键词匹配分数) + Σ(地域加分) + Σ(权威来源加分) + Σ(政策文件特征加分)

评分维度:
- 核心关键词(OPC/一人公司/AI创业等): +10分/次
- 地域关键词(杭州/深圳/上海等): +5分/次
- 权威来源(gov.cn/政府/官方): +20分
- 政策文件特征(关于xxx的通知/若干措施等): +15分/次
```

### 7.3 预置规则示例

```sql
-- 核心概念
INSERT INTO keyword_rules (keyword, match_type, category, weight) VALUES
('OPC', 'contains', '核心概念', 15),
('一人公司', 'contains', '核心概念', 15),
('单人创业', 'contains', '核心概念', 12),
('AI创业', 'contains', 'AI相关', 10),
('人工智能创业', 'contains', 'AI相关', 12);

-- 政策文件正则
INSERT INTO keyword_rules (keyword, match_type, category, weight) VALUES
('关于.{0,30}的通知', 'regex', '政策文件', 20),
('关于.{0,30}的实施意见', 'regex', '政策文件', 20),
('若干措施|扶持政策|支持政策', 'regex', '政策文件', 15);

-- 地域关键词
INSERT INTO keyword_rules (keyword, match_type, category, weight) VALUES
('杭州', 'contains', '地域', 5),
('深圳', 'contains', '地域', 5),
('上海', 'contains', '地域', 5),
('中关村', 'contains', '地域', 5),
('前海', 'contains', '地域', 5),
('临港', 'contains', '地域', 5);
```

---

## 八、API接口设计

### 8.1 订阅源管理 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/v1/sources` | 获取订阅源列表 |
| POST | `/api/v1/sources` | 添加订阅源 |
| GET | `/api/v1/sources/{id}` | 获取单个订阅源 |
| PUT | `/api/v1/sources/{id}` | 更新订阅源 |
| DELETE | `/api/v1/sources/{id}` | 删除订阅源 |
| POST | `/api/v1/sources/{id}/fetch` | 手动触发采集 |
| GET | `/api/v1/sources/{id}/stats` | 获取采集统计 |

### 8.2 文章查询 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/v1/articles` | 获取文章列表(分页) |
| GET | `/api/v1/articles/{id}` | 获取文章详情 |
| GET | `/api/v1/articles/search` | 关键词搜索 |
| GET | `/api/v1/articles/timeline` | 时间线聚合 |
| GET | `/api/v1/articles/stats` | 统计聚合 |

### 8.3 规则管理 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/v1/rules` | 获取规则列表 |
| POST | `/api/v1/rules` | 添加规则 |
| PUT | `/api/v1/rules/{id}` | 更新规则 |
| DELETE | `/api/v1/rules/{id}` | 删除规则 |
| POST | `/api/v1/rules/reload` | 重载规则缓存 |

### 8.4 请求/响应示例

```json
// GET /api/v1/articles?keyword=OPC&category=government&page=1&size=20
{
  "code": 200,
  "data": {
    "items": [
      {
        "id": 1,
        "title": "关于支持人工智能创业的若干措施",
        "summary": "为贯彻落实...",
        "url": "https://www.gov.cn/...",
        "source": "国务院政策文件",
        "published_at": "2026-04-16T10:00:00Z",
        "relevance_score": 85,
        "tags": ["核心概念", "政策文件", "AI相关"]
      }
    ],
    "pagination": {
      "page": 1,
      "size": 20,
      "total": 156
    }
  }
}
```

---

## 九、Go项目集成方案

### 9.1 集成架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        Go热点资讯项目                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │ 定时任务     │  │ 业务逻辑    │  │  数据展示   │              │
│  │ (Cron)      │  │            │  │            │              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
│          │                │                                     │
│          ▼                ▼                                     │
│  ┌─────────────────────────────────────┐                       │
│  │       PostgreSQL 共享数据库          │                       │
│  │  (直接读取 rss_collector.articles)   │                       │
│  └─────────────────────────────────────┘                       │
└─────────────────────────────────────────────────────────────────┘
                    ▲
                    │ 写入
                    │
┌─────────────────────────────────────────────────────────────────┐
│                    RSS采集系统 (Go版)                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │ 定时采集    │  │ 规则匹配    │  │ 数据写入    │              │
│  │ (cron)      │  │ (评分)      │  │ (PostgreSQL)│              │
│  └─────────────┘  └─────────────┘  └─────────────┘              │
└─────────────────────────────────────────────────────────────────┘
```

### 9.2 定时任务写入流程

```
定时触发 (每5分钟)
    │
    ▼
┌─────────────────────────────────────────────┐
│  1. FetchAllSources() 遍历所有启用的订阅源    │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  2. 并发抓取每个RSS源 (goroutine)            │
│     - HTTP GET 请求                         │
│     - 超时30秒/重试3次                       │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  3. ParseFeed() 解析XML                     │
│     - 提取标题/摘要/链接/发布时间             │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  4. CheckDuplicate() URL去重               │
│     - 查询PostgreSQL是否存在                 │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  5. RuleEngine.Match() 规则匹配             │
│     - 计算相关性评分                         │
│     - 打标签                                │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  6. SaveArticle() 写入PostgreSQL           │
│     - articles表                            │
│     - 更新订阅源 last_fetch_time            │
└─────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────┐
│  7. LogFetch() 记录采集日志                  │
│     - fetch_logs表                         │
└─────────────────────────────────────────────┘
```

### 9.3 Go项目读取方案

Go 项目定时任务直接从 PostgreSQL 读取，无需通过 API：

```go
// Go 项目读取示例
func FetchHotArticles() ([]Article, error) {
    db := GetPostgresConnection()

    // 读取最近6小时内高分文章
    query := `
        SELECT a.id, a.title, a.summary, a.url, a.published_at, a.relevance_score, a.tags
        FROM articles a
        INNER JOIN rss_sources s ON a.source_id = s.id
        WHERE a.status = 1
          AND a.published_at > NOW() - INTERVAL '6 hours'
          AND a.relevance_score >= 50
        ORDER BY a.relevance_score DESC
        LIMIT 20
    `

    rows, err := db.Query(query)
    // ...
}
```

### 9.4 共享表设计

Go 项目与 RSS 系统共享以下表：

| 表名 | 用途 | 说明 |
|------|------|------|
| `articles` | 文章内容 | 主数据表，Go项目只读 |
| `rss_sources` | 订阅源 | 配置表，建议只读 |
| `keyword_rules` | 规则 | 建议只读 |

---

## 十、部署架构

### 10.1 开发/测试环境

```
┌─────────────────────────────────────┐
│           本地开发环境               │
│  ┌─────────┐  ┌─────────┐          │
│  │  Go App │  │  API    │          │
│  │(采集器) │  │(Gin)    │          │
│  └─────────┘  └─────────┘          │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐
│  │PostgreSQL│ │ MongoDB │  │  Redis  │
│  │(Docker) │  │(Docker) │  │(Docker) │
│  └─────────┘  └─────────┘  └─────────┘
└─────────────────────────────────────┘
```

### 10.2 Docker Compose 快速启动

```yaml
# docker-compose.yml
version: '3.8'
services:
  collector:
    build: .
    command: ./collector
    ports:
      - "8000:8000"
    environment:
      - DATABASE_URL=postgres://user:pass@postgres:5432/rss_collector?sslmode=disable
      - MONGODB_URL=mongodb://mongo:27017/rss_collector
      - REDIS_URL=redis://redis:6379/0
    depends_on:
      - postgres
      - mongo
      - redis
    restart: unless-stopped

  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
      POSTGRES_DB: rss_collector
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  mongo:
    image: mongo:6.0
    volumes:
      - mongo_data:/data/db
    ports:
      - "27017:27017"

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"

volumes:
  postgres_data:
  mongo_data:
  redis_data:
```

---

## 十一、依赖清单

```
# go.mod
module rss_collector

go 1.21

require (
    github.com/gin-gonic/gin v1.9.1
    github.com/go-playground/validator/v10 v10.16.0
    github.com/jmoiron/sqlx v1.3.5
    github.com/lib/pq v1.10.9
    github.com/mmcdole/gofeed v1.11.1
    github.com/redis/go-redis/v9 v9.3.0
    github.com/robfig/cron/v3 v3.0.1
    github.com/spf13/viper v1.18.2
    go.uber.org/zap v1.26.0
)
```

---

## 十二、配置说明

```bash
# .env.example
# 数据库配置
DATABASE_URL=postgres://user:password@localhost:5432/rss_collector?sslmode=disable

# MongoDB配置
MONGODB_URL=mongodb://localhost:27017/rss_collector

# Redis配置
REDIS_URL=redis://localhost:6379/0

# 应用配置
APP_NAME=rss_collector
DEBUG=false
LOG_LEVEL=info

# 采集配置
FETCH_TIMEOUT=30
MAX_WORKERS=4
DEFAULT_UPDATE_INTERVAL=3600

# API配置
API_PREFIX=/api/v1
CORS_ORIGINS=*
```

---

## 十三、与Go项目的集成流程

### 13.1 部署步骤

1. **部署 RSS 采集系统**
   ```bash
   docker-compose up -d
   ```

2. **初始化数据库**
   ```bash
   psql -h localhost -U user -d rss_collector -f scripts/init_db.sql
   psql -h localhost -U user -d rss_collector -f scripts/seed_data.sql
   ```

3. **Go 项目配置**
   ```go
   // 连接到同一个 PostgreSQL
   DATABASE_URL=postgres://user:pass@postgres:5432/rss_collector?sslmode=disable
   ```

### 13.2 数据权限划分

| 系统 | 表权限 | 说明 |
|------|--------|------|
| RSS采集系统 | 读写 | 负责写入 articles、fetch_logs |
| Go热点资讯 | 只读 | 仅读取 articles 表 |

建议在 PostgreSQL 中创建只读用户：

```sql
-- 创建只读用户（Go项目使用）
CREATE USER readonly WITH PASSWORD 'readonly_password';
GRANT CONNECT ON DATABASE rss_collector TO readonly;
GRANT SELECT ON articles TO readonly;
GRANT SELECT ON rss_sources TO readonly;
```

---

## 十四、里程碑规划

| 阶段 | 周期 | 交付内容 |
|------|------|----------|
| **P0 基础框架** | 1周 | 项目脚手架、Docker Compose、PostgreSQL/MongoDB/Redis、公共模块 |
| **P1 核心采集** | 2周 | RSS解析器、定时调度、订阅源管理、规则引擎 |
| **P2 API服务** | 1周 | REST API、管理后台、数据查询服务 |
| **P3 管理后台** | 2周 | Vue3管理界面、订阅源管理、规则管理、数据看板 |
| **P4 监控告警** | 1周 | 健康度监控、错误告警、采集统计 |

**总计：约7周**
