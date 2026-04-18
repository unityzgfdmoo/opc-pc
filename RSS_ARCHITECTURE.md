# RSS订阅数据采集系统 - 技术架构文档

---

## 一、系统概述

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

---

## 二、系统架构图

### 2.1 三层架构设计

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
│  │  feedparser │  │ HTML清洗/   │  │ 关键词/正则 │  │ 日期/编码   │  │
│  │             │  │ 特殊字符    │  │ 邻近匹配   │  │ 归一化      │  │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘  │
├─────────────────────────────────────────────────────────────────────┤
│                          数据采集层                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                 │
│  │ 定时调度器  │  │ 订阅源管理  │  │ 健康度监控  │                 │
│  │ APScheduler │  │ 配置/状态   │  │ 错误计数/告警│                 │
│  └─────────────┘  └─────────────┘  └─────────────┘                 │
├─────────────────────────────────────────────────────────────────────┤
│                          数据存储层                                  │
│  ┌─────────────┐  ┌─────────────┐                                   │
│  │    MySQL    │  │   MongoDB   │                                   │
│  │ 元数据/配置 │  │ 原始XML/正文│                                   │
│  └─────────────┘  └─────────────┘                                   │
└─────────────────────────────────────────────────────────────────────┘
                              ▲
                              │
                    ┌─────────┴─────────┐
                    │   RSS订阅源        │
                    │ 政府网站/科技媒体   │
                    │ 微信公众号(RSSHub) │
                    └───────────────────┘
```

### 2.2 与整体架构的关系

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
│  │  MySQL  ·  MongoDB  ·  Redis  ·  OSS                             │   │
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

---

## 三、技术栈选型

| 层次 | 组件 | 技术选型 | 说明 |
|------|------|----------|------|
| **语言** | Python | Python 3.10+ | 数据采集领域最成熟生态 |
| **Web框架** | FastAPI | fastapi + uvicorn | 高性能异步API |
| **数据库** | 关系型 | MySQL 8.0 | 元数据存储 |
| **文档存储** | 文档型 | MongoDB | 原始内容存储 |
| **缓存** | KV缓存 | Redis | 热点数据缓存 |
| **任务调度** | 定时任务 | APScheduler | 轻量级定时轮询 |
| **RSS解析** | 解析库 | feedparser | 支持RSS/Atom/RDF |
| **HTTP客户端** | 网络请求 | requests/httpx | 异步HTTP请求 |
| **ORM** | 数据库抽象 | SQLAlchemy 2.0 | 数据库抽象层 |
| **前端** | 管理界面 | Vue3 + Element Plus | 订阅源管理UI |

---

## 四、模块设计

### 4.1 模块架构

```
rss_collector/
├── core/                    # 核心模块
│   ├── __init__.py
│   ├── config.py          # 配置管理
│   ├── database.py         # 数据库连接
│   └── logging.py          # 日志配置
│
├──采集层 (crawler/)
│   ├── __init__.py
│   ├── scheduler.py        # 定时调度器
│   ├── fetcher.py          # RSS抓取器
│   ├── parser.py           # RSS解析器(feedparser)
│   ├── cleaner.py          # HTML清洗器
│   └── monitor.py          # 健康度监控
│
├──处理层 (processor/)
│   ├── __init__.py
│   ├── rule_engine.py      # 规则引擎
│   ├── keyword_matcher.py  # 关键词匹配器
│   ├── scorer.py           # 相关性评分器
│   └── normalizer.py       # 数据标准化
│
├──存储层 (storage/)
│   ├── __init__.py
│   ├── models.py           # SQLAlchemy模型
│   ├── article_repo.py     # 文章仓储
│   ├── source_repo.py      # 订阅源仓储
│   └── rule_repo.py        # 规则仓储
│
├──服务层 (service/)
│   ├── __init__.py
│   ├── source_service.py   # 订阅源管理服务
│   ├── article_service.py  # 文章查询服务
│   ├── stats_service.py    # 统计服务
│   └── alert_service.py    # 告警服务
│
├── API层 (api/)
│   ├── __init__.py
│   ├── router.py           # 路由总览
│   ├── sources.py          # 订阅源API
│   ├── articles.py         # 文章API
│   ├── rules.py           # 规则API
│   └── admin.py           # 管理API
│
├── admin/                  # 管理后台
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
├── scripts/
│   ├── init_db.py          # 数据库初始化
│   ├── seed_sources.py     # 初始化订阅源
│   └── seed_rules.py       # 初始化规则
│
├── tests/
│   ├── test_parser.py
│   ├── test_rule_engine.py
│   └── test_api.py
│
├── pyproject.toml
├── requirements.txt
├── .env.example
└── README.md
```

### 4.2 核心模块职责

| 模块 | 职责 | 关键类/函数 |
|------|------|-------------|
| **scheduler** | 定时任务调度 | `BlockingScheduler`, `fetch_all_sources()` |
| **fetcher** | HTTP请求管理 | `requests.get()`, 超时/重试处理 |
| **parser** | RSS XML解析 | `feedparser.parse()`, `ParsedArticle` |
| **cleaner** | HTML标签清理 | `_clean_html()`, 正则去除标签 |
| **rule_engine** | 规则匹配执行 | `RuleEngine.match()`, `MatchResult` |
| **scorer** | 相关性评分 | `calculate_relevance()`, 多维度评分 |
| **source_service** | 订阅源CRUD | `add_source()`, `update_source()`, `delete_source()` |
| **article_service** | 文章查询 | `search_articles()`, `get_by_source()` |

---

## 五、数据模型

### 5.1 MySQL表结构

```sql
-- 订阅源配置表 rss_sources
CREATE TABLE rss_sources (
    id              INT PRIMARY KEY AUTO_INCREMENT,
    name            VARCHAR(100) NOT NULL COMMENT '订阅源名称',
    url             VARCHAR(500) NOT NULL UNIQUE COMMENT 'RSS地址',
    website_url     VARCHAR(500) COMMENT '原始网站地址',
    category        VARCHAR(50) DEFAULT 'general' COMMENT '分类：government/media/industry',
    priority        INT DEFAULT 5 COMMENT '优先级1-10，数字越大优先级越高',
    update_interval INT DEFAULT 3600 COMMENT '更新间隔秒数',
    status          TINYINT DEFAULT 1 COMMENT '状态：0禁用1启用',
    last_fetch_time DATETIME COMMENT '上次抓取时间',
    last_item_time  DATETIME COMMENT '最新条目时间',
    error_count     INT DEFAULT 0 COMMENT '连续错误次数',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status_priority (status, priority),
    INDEX idx_last_fetch (last_fetch_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='RSS订阅源配置表';

-- 文章内容表 articles
CREATE TABLE articles (
    id              INT PRIMARY KEY AUTO_INCREMENT,
    title           VARCHAR(500) NOT NULL COMMENT '文章标题',
    summary         TEXT COMMENT '文章摘要',
    content         LONGTEXT COMMENT '正文内容',
    url             VARCHAR(500) NOT NULL UNIQUE COMMENT '原始链接',
    source_id       INT NOT NULL COMMENT '来源订阅源ID',
    author          VARCHAR(100) COMMENT '作者',
    published_at    DATETIME COMMENT '发布时间',
    fetched_at      DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '抓取时间',
    relevance_score INT DEFAULT 0 COMMENT '相关性评分',
    tags            VARCHAR(500) COMMENT '标签，多个用逗号分隔',
    status          TINYINT DEFAULT 1 COMMENT '状态：0待审核1已发布2已下架',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_published (published_at),
    INDEX idx_relevance (relevance_score),
    INDEX idx_source_status (source_id, status),
    FOREIGN KEY (source_id) REFERENCES rss_sources(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='文章内容表';

-- 关键词规则表 keyword_rules
CREATE TABLE keyword_rules (
    id                  INT PRIMARY KEY AUTO_INCREMENT,
    keyword             VARCHAR(100) NOT NULL COMMENT '关键词或正则表达式',
    match_type          ENUM('exact', 'contains', 'regex', 'proximity') DEFAULT 'contains'
                        COMMENT '匹配类型：精确/包含/正则/邻近',
    category            VARCHAR(50) COMMENT '关联分类标签',
    weight              INT DEFAULT 1 COMMENT '匹配权重分数',
    proximity_distance  INT DEFAULT 50 COMMENT '邻近匹配距离（字符数）',
    proximity_keywords  VARCHAR(500) COMMENT '邻近匹配的另一关键词',
    status              TINYINT DEFAULT 1 COMMENT '状态：0禁用1启用',
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_match_type (match_type),
    INDEX idx_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='关键词规则表';

-- 规则组配置表 rule_groups
CREATE TABLE rule_groups (
    id              INT PRIMARY KEY AUTO_INCREMENT,
    name            VARCHAR(100) NOT NULL COMMENT '规则组名称',
    description     VARCHAR(500) COMMENT '规则组描述',
    rules           TEXT COMMENT '包含的规则ID列表，JSON格式',
    min_score       INT DEFAULT 0 COMMENT '触发该规则组的最低分数',
    action          ENUM('include', 'exclude', 'tag') DEFAULT 'include'
                    COMMENT '匹配后的动作：包含/排除/打标签',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='规则组配置表';

-- 采集日志表 fetch_logs
CREATE TABLE fetch_logs (
    id              INT PRIMARY KEY AUTO_INCREMENT,
    source_id       INT COMMENT '订阅源ID',
    fetch_time      DATETIME DEFAULT CURRENT_TIMESTAMP,
    item_count      INT DEFAULT 0 COMMENT '获取条目数',
    new_count       INT DEFAULT 0 COMMENT '新增条目数',
    duration_ms     INT COMMENT '执行时长毫秒',
    status          TINYINT COMMENT '状态：0失败1成功',
    error_message   TEXT COMMENT '错误信息',
    INDEX idx_fetch_time (fetch_time),
    INDEX idx_source_time (source_id, fetch_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='采集日志表';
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
                    │ - relevance_score│
                    │ - tags           │
                    └────────┬─────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │  KeywordRule     │
                    │ - keyword        │
                    │ - match_type     │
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
|                |                           |                        |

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

## 九、部署架构

### 9.1 开发/测试环境

```
┌─────────────────────────────────────┐
│           本地开发环境               │
│  ┌─────────┐  ┌─────────┐          │
│  │  FastAPI │  │  MySQL  │          │
│  │  (uvicorn)│ │(Docker) │          │
│  └─────────┘  └─────────┘          │
│  ┌─────────┐  ┌─────────┐          │
│  │ MongoDB │  │  Redis  │          │
│  │(Docker) │  │(Docker) │          │
│  └─────────┘  └─────────┘          │
└─────────────────────────────────────┘
```

### 9.2 Docker Compose 快速启动

```yaml
# docker-compose.yml
version: '3.8'
services:
  api:
    build: .
    ports:
      - "8000:8000"
    environment:
      - DATABASE_URL=mysql+pymysql://user:pass@mysql:3306/rss_collector
      - MONGODB_URL=mongodb://mongo:27017/rss_collector
      - REDIS_URL=redis://redis:6379/0
    depends_on:
      - mysql
      - mongo
      - redis

  mysql:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: pass
      MYSQL_DATABASE: rss_collector
    volumes:
      - mysql_data:/var/lib/mysql

  mongo:
    image: mongo:6.0
    volumes:
      - mongo_data:/data/db

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data

volumes:
  mysql_data:
  mongo_data:
  redis_data:
```

---

## 十、依赖清单

```
# requirements.txt
fastapi>=0.109.0
uvicorn[standard]>=0.27.0
sqlalchemy>=2.0.0
pymysql>=1.1.0
pymongo>=4.6.0
redis>=5.0.0
feedparser>=6.0.0
requests>=2.31.0
httpx>=0.26.0
apscheduler>=3.10.0
pydantic>=2.5.0
pydantic-settings>=2.1.0
python-dotenv>=1.0.0
loguru>=0.7.0
```

---

## 十一、配置说明

```bash
# .env.example
DATABASE_URL=mysql+pymysql://user:password@localhost:3306/rss_collector
MONGODB_URL=mongodb://localhost:27017/rss_collector
REDIS_URL=redis://localhost:6379/0

# 应用配置
APP_NAME=RSSCollector
DEBUG=false
LOG_LEVEL=INFO

# 采集配置
FETCH_TIMEOUT=30
MAX_WORKERS=4
DEFAULT_UPDATE_INTERVAL=3600

# API配置
API_PREFIX=/api/v1
CORS_ORIGINS=*
```

---

## 十二、与整体架构的集成

本RSS采集系统作为OPC数据采集体系的基础渠道，需与整体架构进行以下集成：

### 12.1 消息队列集成（可选扩展）

当系统规模扩大时，可引入RabbitMQ实现异步处理：

```python
# 采集完成后发送消息
rabbitmq.publish(
    exchange='opc.exchange',
    routing_key='collection.rss.result',
    payload={
        'source': source_name,
        'count': new_count,
        'articles': [...]
    }
)
```

### 12.2 共享存储层

| 存储组件 | 用途 | 共享说明 |
|----------|------|----------|
| MySQL | 元数据 | 与其他服务共享keywords、data_sources表 |
| MongoDB | 文档内容 | 与Parse服务共享articles_content集合 |
| Redis | 缓存/去重 | 共享URL去重Set、Bloom Filter |

### 12.3 统一监控

```
RSS采集指标 ──→ Prometheus ──→ Grafana
                    │
                    ▼
              统一看板(包含搜索引擎监控、社交媒体监控指标)
```

---

## 十三、里程碑规划

| 阶段 | 周期 | 交付内容 |
|------|------|----------|
| **P0 基础框架** | 1周 | 项目脚手架、Docker Compose、MySQL/Mongo/Redis、公共模块 |
| **P1 核心采集** | 2周 | RSS解析器、定时调度、订阅源管理、规则引擎 |
| **P2 API服务** | 1周 | REST API、管理后台、数据查询服务 |
| **P3 管理后台** | 2周 | Vue3管理界面、订阅源管理、规则管理、数据看板 |
| **P4 监控告警** | 1周 | 健康度监控、错误告警、采集统计 |

**总计：约7周**
