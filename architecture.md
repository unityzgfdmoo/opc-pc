# OPC 关键词监控 + 搜索引擎数据采集系统 — 技术架构设计

---

## 1. 系统架构总览

### 1.1 设计原则

| 原则 | 说明 |
|------|------|
| 松耦合 | 各服务通过消息队列异步通信，避免同步依赖 |
| 可伸缩 | 无状态服务支持水平扩展，有状态组件通过集群保证容量 |
| 容错性 | 任意单服务故障不导致数据丢失，消息队列提供缓冲 |
| 可观测 | 全链路日志、指标采集、告警通知覆盖所有服务 |
| 渐进式 | 初期 Docker Compose 部署，规模增长后平滑迁移 K8s |

### 1.2 五层架构模型

```
┌─────────────────────────────────────────────────────────────┐
│                    应用服务层 (Application)                   │
│   REST API  ·  WebSocket  ·  管理后台  ·  数据看板            │
├─────────────────────────────────────────────────────────────┤
│                    任务调度层 (Scheduler)                      │
│   周期任务  ·  即时任务  ·  DAG依赖任务  ·  任务监控            │
├─────────────────────────────────────────────────────────────┤
│                    数据处理层 (Processing)                     │
│   内容解析  ·  数据去重  ·  内容过滤  ·  格式标准化            │
├─────────────────────────────────────────────────────────────┤
│                    数据采集层 (Collection)                     │
│   搜索引擎监控  ·  社交媒体监控  ·  网页抓取                   │
├─────────────────────────────────────────────────────────────┤
│                    数据存储层 (Storage)                        │
│   MySQL  ·  MongoDB  ·  Redis  ·  OSS  ·  Elasticsearch       │
└─────────────────────────────────────────────────────────────┘
```

### 1.3 服务拆分全景

```
                          ┌──────────────┐
                          │  API Gateway │  (Nginx / Traefik)
                          └──────┬───────┘
                                 │
            ┌────────────────────┼─────────────────────┐
            │                    │                      │
    ┌───────▼──────┐   ┌────────▼───────┐   ┌──────────▼──────┐
    │  Admin API   │   │  Query API     │   │  Notify API     │
    │  (管理接口)  │   │  (查询接口)    │   │  (通知接口)     │
    └───────┬──────┘   └────────┬───────┘   └──────────┬──────┘
            │                    │                      │
            └────────────────────┼──────────────────────┘
                                 │
                          ┌──────▼───────┐
                          │   RabbitMQ   │  (消息总线)
                          └──────┬───────┘
                                 │
     ┌──────────┬─────────┬──────┼──────┬──────────┬──────────┐
     │          │         │      │      │          │          │
┌────▼───┐ ┌───▼────┐ ┌──▼───┐ ┌▼────┐ ┌▼──────┐ ┌▼──────┐ ┌▼──────┐
│Search  │ │Social  │ │Crawl │ │Parse│ │Dedup  │ │Storage│ │Task   │
│Engine  │ │Media   │ │Web   │ │Svc  │ │Svc    │ │Svc    │ │Sched  │
│Monitor │ │Monitor │ │Svc   │ │     │ │       │ │       │ │Svc    │
└────────┘ └────────┘ └──────┘ └─────┘ └───────┘ └───────┘ └───────┘
     │          │         │                  │          │
     └──────────┴─────────┴──────────────────┴──────────┘
                          │
               ┌──────────▼──────────┐
               │   Data Infrastructure│
               │  MySQL·Mongo·Redis   │
               │  OSS·ES              │
               └─────────────────────┘
```

---

## 2. 消息队列拓扑设计

### 2.1 Exchange / Queue 规划

RabbitMQ 采用 **topic exchange** 模式，按 `collection.*`、`processing.*`、`notification.*` 三个路由前缀组织消息流：

| Exchange | Routing Key 模式 | 消费者 | 说明 |
|----------|-------------------|--------|------|
| `opc.exchange` | `collection.search.result` | Parse Svc | 搜索引擎采集结果 |
| `opc.exchange` | `collection.social.result` | Parse Svc | 社交媒体采集结果 |
| `opc.exchange` | `collection.crawl.raw` | Parse Svc | 网页抓取原始页面 |
| `opc.exchange` | `processing.parsed` | Dedup Svc | 解析后的结构化数据 |
| `opc.exchange` | `processing.deduped` | Storage Svc | 去重后的干净数据 |
| `opc.exchange` | `notification.alert` | Notify Svc | 告警通知 |
| `opc.exchange` | `notification.report` | Notify Svc | 日报/周报 |

### 2.2 消息体规范

所有消息统一采用以下信封格式：

```json
{
  "msg_id": "uuid-v4",
  "msg_type": "collection.search.result",
  "timestamp": "2026-04-16T10:30:00Z",
  "source": "search-engine-monitor",
  "trace_id": "trace-uuid",
  "payload": { ... }
}
```

- `msg_id`：全局唯一，用于幂等消费
- `trace_id`：贯穿采集→解析→去重→存储全链路，用于问题追踪
- 消费者必须实现幂等性，基于 `msg_id` 去重

### 2.3 可靠性保障

| 机制 | 配置 |
|------|------|
| 消息持久化 | Exchange + Queue 均声明 durable |
| 消费确认 | manual ack，处理完成后才确认 |
| 死信队列 | 每个业务队列绑定 DLX，3 次重试后进入 DLQ |
| 消息 TTL | 根据业务设置 1h~24h，防止堆积过期数据 |

---

## 3. 核心服务详细设计

### 3.1 搜索引擎监控服务 (search-engine-monitor)

#### 3.1.1 内部架构

```
┌─────────────────────────────────────────────┐
│            Search Engine Monitor             │
│                                             │
│  ┌───────────┐  ┌──────────┐  ┌───────────┐ │
│  │ Keyword   │  │ Adapter  │  │ Rate      │ │
│  │ Manager   │  │ Registry │  │ Limiter   │ │
│  └─────┬─────┘  └────┬─────┘  └─────┬─────┘ │
│        │              │              │        │
│  ┌─────▼──────────────▼──────────────▼─────┐ │
│  │          Search Orchestrator             │ │
│  │   - 任务分发    - 结果聚合    - 异常处理   │ │
│  └────────────────────┬────────────────────┘ │
│                       │                      │
│  ┌────────────────────▼────────────────────┐ │
│  │        Adapter Implementations          │ │
│  │  BaiduAdapter | BingAdapter | SogoAdapter│ │
│  └────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```

#### 3.1.2 关键词管理模型

```python
class Keyword:
    id: str               # UUID
    text: str              # 关键词文本，如 "OPC政策"
    category: str          # core | extended | regional | competitor
    priority: int          # 1-5，5最高
    status: str             # active | paused | archived
    search_engine: list     # ["baidu", "bing", "sogou"]
    schedule_cron: str      # 调度表达式，如 "*/30 * * * *"
    last_searched_at: datetime
    search_count: int       # 历史搜索次数
    result_count: int       # 历史命中条数
    created_at: datetime
    updated_at: datetime
```

#### 3.1.3 Adapter 适配器接口

```python
from abc import ABC, abstractmethod
from dataclasses import dataclass

@dataclass
class SearchResult:
    title: str
    snippet: str
    url: str
    source_site: str
    published_at: str | None
    relevance_score: float

class SearchAdapter(ABC):
    """搜索引擎适配器基类"""

    @abstractmethod
    async def search(self, keyword: str, page: int = 1) -> list[SearchResult]:
        ...

    @abstractmethod
    async def health_check(self) -> bool:
        ...

    @abstractmethod
    def get_name(self) -> str:
        ...
```

#### 3.1.4 请求频率控制策略

采用 **令牌桶 + 自适应退避** 组合策略：

```
请求流程:
  ┌──────────┐    令牌桶     ┌──────────┐    响应检测    ┌──────────────┐
  │ 发起请求  │ ──可用?──→ │ 执行请求  │ ──状态码──→ │ 自适应退避    │
  └──────────┘              └──────────┘              │ 200: 正常     │
       │ 否                                           │ 429: +30s     │
       ▼                                              │ 403: 切IP     │
   等待/排队                                          │ 验证码: 暂停  │
                                                      └──────────────┘
```

| 参数 | 默认值 | 说明 |
|------|--------|------|
| 单IP QPS 上限 | 0.5 req/s | 每秒不超过0.5次请求 |
| 代理池大小 | 20-50 个 | 住宅代理为主 |
| 退避基数 | 30s | 触发限制后等待时间 |
| 退避上限 | 300s | 最大退避时间 |
| 慢启动时长 | 10 min | 新关键词前10分钟低频采集 |

---

### 3.2 社交媒体监控服务 (social-media-monitor)

#### 3.2.1 内部架构

```
┌──────────────────────────────────────────────┐
│           Social Media Monitor                │
│                                              │
│  ┌──────────┐  ┌───────────┐  ┌───────────┐  │
│  │ Account  │  │ Platform  │  │ Pre-      │  │
│  │ Whitelist│  │ Client    │  │ Filter    │  │
│  │ Manager  │  │ Pool      │  │ Engine    │  │
│  └────┬─────┘  └─────┬─────┘  └─────┬─────┘  │
│       │              │               │        │
│  ┌────▼──────────────▼───────────────▼─────┐  │
│  │          Social Orchestrator            │  │
│  │  - 平台选择  - 结果聚合  - 过滤判定     │  │
│  └────────────────┬───────────────────────┘  │
│                   │                           │
│  ┌────────────────▼───────────────────────┐  │
│  │     Platform Implementations           │  │
│  │  WeChatClient | WeiboClient | Xiaohongshu│
│  └────────────────────────────────────────┘  │
└──────────────────────────────────────────────┘
```

#### 3.2.2 公众号白名单与优先级

```python
class MonitoredAccount:
    id: str
    platform: str             # wechat | weibo | xiaohongshu
    account_id: str            # 公众号ID / 微博UID
    account_name: str          # "杭州发布"
    account_type: str          # government | kol | media | enterprise
    credibility_score: float   # 0.0-1.0 可信度评分
    priority: int               # 1-5
    last_checked_at: datetime
    status: str                 # active | paused
```

#### 3.2.3 内容预过滤规则链

```
原始内容 ──→ [来源可信度] ──→ [关键词匹配度] ──→ [情感倾向] ──→ [垃圾识别] ──→ 入库
               评分<0.3丢弃     相关度<0.4丢弃    负面过滤       广告/刷量过滤
```

| 过滤器 | 实现方式 | 阈值 |
|--------|---------|------|
| 来源可信度 | 账号认证状态 + 粉丝量 + 历史质量 | score < 0.3 丢弃 |
| 关键词匹配度 | TF-IDF 余弦相似度 vs 关键词库 | score < 0.4 丢弃 |
| 情感倾向 | 文本情感分析模型 (BERT微调) | 强负面 + 无信息量丢弃 |
| 垃圾识别 | 规则 + 正则 (广告/抽奖/刷量) | 命中即丢弃 |

---

### 3.3 网页抓取服务 (crawl-service)

#### 3.3.1 内部架构

```
┌───────────────────────────────────────────────────┐
│                  Crawl Service                      │
│                                                    │
│  ┌────────────┐   ┌─────────────┐  ┌────────────┐  │
│  │ Static     │   │ Dynamic     │  │ Proxy      │  │
│  │ Crawler    │   │ Renderer    │  │ Manager    │  │
│  │ (Scrapy)   │   │ (Playwright)│  │            │  │
│  └─────┬──────┘   └──────┬──────┘  └─────┬──────┘  │
│        │                 │                │          │
│  ┌─────▼─────────────────▼────────────────▼──────┐  │
│  │              Crawl Orchestrator                │  │
│  │   - URL调度  - 模式选择  - 重试策略  - 超时控制 │  │
│  └───────────────────┬───────────────────────────┘  │
│                      │                               │
│  ┌───────────────────▼────────────────────────────┐  │
│  │           Request Disguise Engine               │  │
│  │  UA轮换 | Cookie池 | Referer伪造 | TLS指纹      │  │
│  └────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────┘
```

#### 3.3.2 抓取模式选择策略

```
URL入队 ──→ 检测页面类型 ──→ 静态页面 ──→ Scrapy + BeautifulSoup
                         └──→ 动态页面 ──→ Playwright 渲染
                         └──→ 未知类型 ──→ 先尝试静态，失败后降级为动态
```

#### 3.3.3 代理 IP 管理模型

```python
class ProxyIP:
    ip: str
    port: int
    protocol: str           # http | https | socks5
    provider: str           # 代理服务商名称
    region: str              # 地域
    avg_latency_ms: float   # 平均延迟
    success_rate: float     # 成功率 0.0-1.0
    last_checked_at: datetime
    total_requests: int
    fail_count: int         # 连续失败次数
    status: str             # healthy | degraded | dead

# 健康检查策略:
# - 每5分钟对池内所有代理执行连通性检测
# - 连续3次失败 → 标记 dead，移出可用池
# - success_rate < 0.7 → 标记 degraded，降低使用权重
# - 每小时从服务商API补充新代理至目标池大小
```

#### 3.3.4 请求伪装策略

```python
DISGUISE_CONFIG = {
    "user_agents": [
        # Chrome / Firefox / Safari 最新5个版本的UA
        # 每100次请求轮换一次
    ],
    "cookie_pool": {
        "max_size": 200,
        "rotate_interval": "30min",
        "domains": ["baidu.com", "weibo.com", ...]
    },
    "request_interval": {
        "min_ms": 2000,       # 最小请求间隔 2s
        "max_ms": 8000,       # 最大请求间隔 8s
        "distribution": "lognormal"  # 对数正态分布，模拟人类行为
    },
    "referer": "auto"        # 自动构造来源页 Referer
}
```

---

### 3.4 内容解析服务 (parse-service)

#### 3.4.1 内部架构

```
┌────────────────────────────────────────────────────┐
│                   Parse Service                      │
│                                                     │
│  ┌──────────┐  ┌───────────┐  ┌──────────────────┐  │
│  │ Article  │  │ Metadata  │  │ Media            │  │
│  │ Extractor│  │ Extractor │  │ Extractor        │  │
│  │(trafilat.│  │           │  │ (img/video/url)   │  │
│  │ newspaper│  │           │  │                  │  │
│  └────┬─────┘  └─────┬─────┘  └────────┬────────┘  │
│       │              │                  │            │
│  ┌────▼──────────────▼──────────────────▼─────────┐ │
│  │             Parse Pipeline                      │ │
│  │  HTML清洗 → 正文提取 → 元数据提取 → 媒体提取    │ │
│  │  → 文本标准化 → 输出结构化文档                    │ │
│  └────────────────┬───────────────────────────────┘ │
│                    │                                 │
│  ┌─────────────────▼───────────────────────────────┐ │
│  │          Site-specific Rules                     │ │
│  │  GovSiteRule | NewsSiteRule | SocialRule | ...   │ │
│  └─────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

#### 3.4.2 解析输出数据模型

```python
@dataclass
class ParsedDocument:
    # --- 核心字段 ---
    doc_id: str               # 文档唯一ID (URL hash)
    url: str                  # 原始URL
    title: str                # 标题
    body_text: str            # 正文纯文本
    body_html: str            # 正文HTML（保留格式）
    summary: str              # 摘要（正文前200字或meta描述）

    # --- 元数据 ---
    published_at: datetime | None   # 发布时间
    source_site: str                # 来源网站
    author: str | None              # 作者
    keywords: list[str]             # 文章标签/关键词
    language: str                   # 语言 zh/en

    # --- 媒体资源 ---
    images: list[MediaRef]          # 图片引用
    videos: list[MediaRef]          # 视频引用
    external_links: list[str]       # 外部链接

    # --- 采集元信息 ---
    collected_at: datetime          # 采集时间
    parser_version: str             # 解析器版本
    raw_html_stored: bool           # 原始HTML是否已存储

@dataclass
class MediaRef:
    url: str
    media_type: str           # image | video
    alt_text: str | None
    local_path: str | None    # OSS本地化路径
```

---

### 3.5 数据去重服务 (dedup-service)

#### 3.5.1 去重流水线

```
新文档入队 ──→ [URL去重] ──→ [SimHash指纹] ──→ [相似度比对] ──→ 输出判定
               │                │                │
          Redis Set /        64bit指纹        海明距离 ≤ 3
          Bloom Filter       计算             → 判定为重复
```

#### 3.5.2 两级去重实现

**Level 1 — URL去重 (Redis)**

```python
# 方案A: Redis Set (精确，内存开销大)
redis.sadd("dedup:urls", url_hash)
redis.sismember("dedup:urls", url_hash)

# 方案B: Bloom Filter (省内存，极低误判率)
# 使用 Redis + RedisBloom 模块
BF.RESERVE dedup:url_bloom 0.001 10000000
BF.ADD dedup:url_bloom url_hash
BF.EXISTS dedup:url_bloom url_hash
```

**Level 2 — 内容去重 (SimHash)**

```python
import simhash

def compute_fingerprint(text: str) -> int:
    """计算文本的SimHash指纹"""
    return simhash.Simhash(text, f=64).value

def is_duplicate(fp1: int, fp2: int, threshold: int = 3) -> bool:
    """海明距离 ≤ threshold 视为重复"""
    return bin(fp1 ^ fp2).count('1') <= threshold

# 存储结构: Redis Sorted Set
# key: dedup:simhash:{prefix_8bit}
# member: fingerprint
# score: fingerprint
# 查询时仅比对同前缀的桶，O(logN)
```

#### 3.5.3 增量去重 — 时间窗口策略

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Window Day-0 │  │ Window Day-1 │  │ Window Day-2 │
│ (7天前)      │  │ (昨天)       │  │ (今天)       │
│ 严格度: 低   │  │ 严格度: 中   │  │ 严格度: 高   │
│ 阈值: 海明≤1 │  │ 阈值: 海明≤2 │  │ 阈值: 海明≤3 │
└──────────────┘  └──────────────┘  └──────────────┘
         ↓ 超过30天的窗口自动清理（TTL）
```

---

### 3.6 数据存储服务 (storage-service)

#### 3.6.1 存储架构

```
                      ┌─────────────────┐
                      │  Storage Service │
                      │  (统一写入接口)  │
                      └────────┬────────┘
                               │
          ┌────────────────────┼────────────────────┐
          │                    │                     │
   ┌──────▼──────┐   ┌────────▼───────┐   ┌──────────▼───────┐
   │   MySQL     │   │   MongoDB     │   │   Object Storage  │
   │  (元数据)   │   │  (文档内容)   │   │   (OSS 媒体文件) │
   └─────────────┘   └────────────────┘   └──────────────────┘
          │                    │                     │
          └────────────────────┼─────────────────────┘
                               │
                      ┌────────▼────────┐
                      │     Redis       │
                      │   (缓存层)      │
                      └────────────────┘
```

#### 3.6.2 MySQL 表结构设计

```sql
-- 文章元数据表
CREATE TABLE articles (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    doc_id          VARCHAR(64) NOT NULL UNIQUE COMMENT '文档唯一ID',
    title           VARCHAR(512) NOT NULL,
    summary         VARCHAR(1024),
    url             VARCHAR(2048) NOT NULL,
    source_site     VARCHAR(128),
    author          VARCHAR(128),
    published_at    DATETIME,
    collected_at    DATETIME NOT NULL,
    category        VARCHAR(64),
    keywords_json   JSON COMMENT '关键词标签JSON数组',
    status          TINYINT DEFAULT 0 COMMENT '0-待处理 1-已入库 2-已忽略',
    fingerprint     BIGINT UNSIGNED COMMENT 'SimHash指纹',
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_published (published_at DESC),
    INDEX idx_source (source_site),
    INDEX idx_category (category),
    INDEX idx_collected (collected_at DESC),
    INDEX idx_fingerprint (fingerprint),
    FULLTEXT INDEX ft_title (title)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 关键词表
CREATE TABLE keywords (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    keyword_text    VARCHAR(256) NOT NULL,
    category        ENUM('core','extended','regional','competitor'),
    priority        TINYINT DEFAULT 3,
    status          ENUM('active','paused','archived') DEFAULT 'active',
    schedule_cron   VARCHAR(64),
    search_count    INT DEFAULT 0,
    result_count    INT DEFAULT 0,
    last_searched_at DATETIME,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_keyword (keyword_text, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 数据源表
CREATE TABLE data_sources (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name            VARCHAR(128) NOT NULL,
    source_type     ENUM('search_engine','wechat','weibo','xiaohongshu','other'),
    base_url        VARCHAR(512),
    api_endpoint    VARCHAR(512),
    auth_config     JSON COMMENT '加密存储的认证信息',
    rate_limit_qps  DECIMAL(5,2) DEFAULT 0.50,
    status          ENUM('active','paused','error') DEFAULT 'active',
    health_status   ENUM('healthy','degraded','dead') DEFAULT 'healthy',
    last_checked_at DATETIME,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 任务执行记录表
CREATE TABLE task_executions (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    task_type       VARCHAR(64) NOT NULL,
    task_params     JSON,
    status          ENUM('pending','running','success','failed','cancelled') DEFAULT 'pending',
    started_at      DATETIME,
    finished_at     DATETIME,
    duration_ms     INT,
    items_processed INT DEFAULT 0,
    items_failed    INT DEFAULT 0,
    error_message   TEXT,
    triggered_by    VARCHAR(64) COMMENT 'cron|manual|dependency',
    trace_id        VARCHAR(64),
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_type_status (task_type, status),
    INDEX idx_started (started_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

#### 3.6.3 MongoDB 文档结构

```javascript
// collection: articles_content
{
  "_id": "doc_id_hash",
  "url": "https://...",
  "title": "文章标题",
  "raw_html": "原始HTML内容（可压缩存储）",
  "body_text": "提取的正文纯文本",
  "body_html": "提取的正文HTML",
  "metadata": {
    "published_at": ISODate("2026-04-16T08:00:00Z"),
    "source_site": "政府网站",
    "author": "张三",
    "keywords": ["OPC", "一人公司"],
    "language": "zh"
  },
  "media": {
    "images": [
      {"url": "https://...", "alt": "图片描述", "local_path": "oss://bucket/key"}
    ],
    "videos": [],
    "external_links": ["https://..."]
  },
  "parsed_at": ISODate("2026-04-16T10:30:00Z"),
  "parser_version": "1.2.0"
}
// TTL Index: 90天后自动清理原始HTML（保留元数据和正文）
// db.articles_content.createIndex({"parsed_at": 1}, {expireAfterSeconds: 7776000})
```

#### 3.6.4 Redis 缓存策略

| 数据类型 | Key 模式 | 数据结构 | TTL | 说明 |
|----------|----------|---------|-----|------|
| 文章详情 | `cache:article:{doc_id}` | String (JSON) | 1h | 热点文章缓存 |
| 搜索结果 | `cache:search:{keyword_hash}` | String (JSON) | 10min | 关键词搜索缓存 |
| 系统配置 | `config:global` | Hash | 无 (手动失效) | 全局配置 |
| URL去重 | `dedup:urls` | Set / Bloom | 30d | 已处理URL集合 |
| SimHash | `dedup:simhash:{prefix}` | Sorted Set | 30d | 内容指纹分桶 |
| 代理池 | `proxy:pool` | Sorted Set | — | 按分数排序可用代理 |
| 任务锁 | `lock:task:{task_id}` | String | 5min | 分布式锁，防任务重复执行 |
| 实时统计 | `stats:daily:{date}` | Hash | 7d | 当日采集量/去重量等 |

---

### 3.7 任务调度服务 (task-scheduler)

#### 3.7.1 内部架构

```
┌───────────────────────────────────────────────────┐
│                 Task Scheduler                      │
│                                                    │
│  ┌──────────────┐  ┌───────────────┐  ┌─────────┐ │
│  │ Cron         │  │ DAG          │  │ Task    │ │
│  │ Engine       │  │ Engine       │  │ Monitor │ │
│  │ (APScheduler)│  │ (自研/Celery)│  │         │ │
│  └──────┬───────┘  └──────┬───────┘  └────┬────┘ │
│         │                  │                │      │
│  ┌──────▼──────────────────▼────────────────▼──┐ │
│  │            Task Dispatcher                    │ │
│  │  - 优先级队列  - 并发控制  - 超时管理          │ │
│  └──────────────────────┬──────────────────────┘ │
│                         │                          │
│  ┌──────────────────────▼──────────────────────┐  │
│  │           Worker Pool (asyncio)              │  │
│  │  [Worker1] [Worker2] [Worker3] ... [WorkerN] │  │
│  └─────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────┘
```

#### 3.7.2 任务类型与默认调度

| 任务 | 类型 | Cron | 优先级 | 超时 |
|------|------|------|--------|------|
| 关键词搜索 (各搜索引擎) | 周期 | `*/30 * * * *` | 3 | 10min |
| 重点网站内容检查 | 周期 | `0 * * * *` | 4 | 15min |
| 公众号文章拉取 | 周期 | `*/20 * * * *` | 3 | 10min |
| 微博话题监控 | 周期 | `*/15 * * * *` | 2 | 5min |
| 数据统计日报 | 周期 | `0 6 * * *` | 2 | 30min |
| 数据源健康检查 | 周期 | `0 0 * * 1` | 1 | 20min |
| 手动触发采集 | 即时 | — | 5 (最高) | 15min |
| 搜索→抓取→解析→去重 | DAG | 依赖触发 | 3 | 级联 |

#### 3.7.3 DAG 任务编排

```
关键词搜索任务
    │
    ├──→ URL提取 ──→ 网页抓取 ──→ 内容解析 ──→ 数据去重 ──→ 数据存储
    │                                              │
    └──→ 直接API结果 ──────────────────────────────┘
```

DAG 执行规则：
- 前置任务成功 → 自动触发下游
- 前置任务失败 → 重试3次，仍失败则标记 DAG 失败，发送告警
- 支持条件分支：API 结果直接进入去重，网页结果需先解析

#### 3.7.4 任务监控与告警

```python
class AlertRule:
    """告警规则示例"""
    task_timeout: AlertCondition = {
        "metric": "task_duration_ms",
        "op": ">",
        "threshold": 600_000,  # 10分钟
        "level": "warning"
    }
    task_failure_rate: AlertCondition = {
        "metric": "task_failure_rate_1h",
        "op": ">",
        "threshold": 0.3,       # 30%失败率
        "level": "critical"
    }
    queue_backlog: AlertCondition = {
        "metric": "rabbitmq_queue_depth",
        "op": ">",
        "threshold": 10000,
        "level": "warning"
    }
```

告警通道：企业微信机器人 / 邮件 / 短信（逐级升级）

---

### 3.8 应用服务层 (application-layer)

#### 3.8.1 API 设计

```
┌────────────────────────────────────────────┐
│              API Gateway (Nginx)            │
│         https://api.opc-monitor.com         │
├──────────────┬─────────────────────────────┤
│  Admin API   │  Query API  │  Notify API    │
│  /admin/*    │  /api/v1/* │  /notify/*      │
├──────────────┼────────────┼─────────────────┤
│ 关键词CRUD   │ 文章搜索   │ WebHook回调     │
│ 数据源CRUD   │ 文章详情   │ 邮件通知        │
│ 任务管理     │ 统计报表   │ 企微推送        │
│ 系统配置     │ 导出数据   │ 短信告警        │
└──────────────┴────────────┴─────────────────┘
```

核心 API 端点：

```
# 查询接口
GET    /api/v1/articles?keyword=OPC&page=1&size=20
GET    /api/v1/articles/{doc_id}
GET    /api/v1/articles/search?q=一人公司+政策&from=2026-01-01
GET    /api/v1/stats/daily?date=2026-04-16
GET    /api/v1/stats/keywords

# 管理接口
POST   /admin/keywords
PUT    /admin/keywords/{id}
DELETE /admin/keywords/{id}
POST   /admin/tasks/trigger           # 手动触发任务
GET    /admin/tasks/executions         # 任务执行记录
GET    /admin/sources/health           # 数据源健康状态
```

#### 3.8.2 认证鉴权

- JWT Token 认证
- RBAC 角色模型：admin / operator / viewer
- API Key 用于服务间内部调用

---

## 4. 数据流全景

### 4.1 主数据流（采集→入库）

```
                        ┌───────────┐
                        │ Keyword DB│
                        └─────┬─────┘
                              │ 关键词列表
                              ▼
┌─────────┐  搜索请求  ┌──────────────┐  搜索结果  ┌──────────┐
│  Task   │───────────→│Search Engine │──────────→│RabbitMQ  │
│Scheduler│            │  Monitor     │           │exchange  │
└─────────┘           └──────────────┘           └────┬─────┘
                                                       │ collection.search.result
┌─────────┐  采集URL  ┌──────────────┐  原始HTML  ┌────▼─────┐
│  Task   │───────────→│  Crawl       │──────────→│RabbitMQ  │
│Scheduler│            │  Service     │           │exchange  │
└─────────┘           └──────────────┘           └────┬─────┘
                                                       │ collection.crawl.raw
                                                       ▼
                                              ┌───────────────┐
                                              │  Parse Service │
                                              │  - 正文提取    │
                                              │  - 元数据提取  │
                                              │  - 媒体提取    │
                                              └───────┬───────┘
                                                      │ processing.parsed
                                                      ▼
                                              ┌───────────────┐
                                              │  Dedup Service │
                                              │  - URL去重     │
                                              │  - SimHash去重 │
                                              └───────┬───────┘
                                                      │ processing.deduped
                                                      ▼
                                              ┌───────────────┐
                                              │Storage Service │
                                              │  - MySQL写入   │
                                              │  - Mongo写入   │
                                              │  - Redis缓存   │
                                              │  - OSS媒体存储 │
                                              └───────────────┘
```

### 4.2 告警通知流

```
任意服务异常 ──→ RabbitMQ (notification.alert) ──→ Notify Service
                                                      │
                                              ┌───────┼───────┐
                                              ▼       ▼       ▼
                                           企微机器人  邮件   短信
```

---

## 5. 技术栈清单

### 5.1 后端

| 组件 | 技术选型 | 版本 | 用途 |
|------|---------|------|------|
| 开发语言 | Python | 3.11+ | 主力开发语言 |
| Web框架 | FastAPI | 0.100+ | API服务、管理后台后端 |
| 异步框架 | asyncio + uvicorn | — | 高并发IO处理 |
| 任务调度 | APScheduler | 3.10+ | 周期任务调度 |
| DAG引擎 | Celery (可选) | 5.3+ | 复杂依赖任务编排 |
| 爬虫框架 | Scrapy | 2.11+ | 静态页面批量抓取 |
| 浏览器引擎 | Playwright | 1.40+ | 动态页面渲染 |
| HTML解析 | trafilatura + BeautifulSoup4 | — | 正文提取与HTML解析 |
| 去重算法 | simhash | — | SimHash指纹计算 |
| HTTP客户端 | httpx | 0.25+ | 异步HTTP请求 |
| ORM | SQLAlchemy | 2.0+ | 数据库操作 |
| ODM | Motor (MongoDB async) | 3.3+ | MongoDB异步驱动 |

### 5.2 前端

| 组件 | 技术选型 | 用途 |
|------|---------|------|
| 框架 | Vue 3 + TypeScript | 管理后台 |
| UI库 | Element Plus | 组件库 |
| 构建工具 | Vite | 开发构建 |
| 图表 | ECharts | 数据看板可视化 |

### 5.3 中间件

| 组件 | 技术选型 | 版本 | 用途 |
|------|---------|------|------|
| 消息队列 | RabbitMQ | 3.12+ | 服务间异步通信 |
| 关系库 | MySQL | 8.0+ | 元数据存储 |
| 文档库 | MongoDB | 7.0+ | 文章内容存储 |
| 缓存 | Redis | 7.0+ | 缓存+去重+分布式锁 |
| 对象存储 | 阿里云OSS / MinIO | — | 媒体文件存储 |
| 搜索引擎 | Elasticsearch (可选) | 8.x | 全文检索（后期扩展） |

### 5.4 基础设施

| 组件 | 技术选型 | 用途 |
|------|---------|------|
| 容器化 | Docker | 应用打包 |
| 编排 | Docker Compose → K8s | 部署编排 |
| 反向代理 | Nginx / Traefik | API网关、负载均衡 |
| 日志 | Loki + Promtail (轻量) 或 ELK | 日志聚合 |
| 监控 | Prometheus + Grafana | 指标监控 |
| CI/CD | GitHub Actions / GitLab CI | 持续集成部署 |

---

## 6. 部署架构

### 6.1 阶段一：单机 Docker Compose（MVP）

适用于开发测试和初期上线，日采集量 < 10万条。

```yaml
# docker-compose.yml 核心结构
version: "3.8"
services:
  # --- 应用服务 ---
  api:
    build: ./services/api
    ports: ["8000:8000"]
    depends_on: [mysql, mongo, redis, rabbitmq]

  scheduler:
    build: ./services/scheduler
    depends_on: [rabbitmq, redis]

  search-monitor:
    build: ./services/search-monitor
    depends_on: [rabbitmq, redis]

  social-monitor:
    build: ./services/social-monitor
    depends_on: [rabbitmq, redis]

  crawl-service:
    build: ./services/crawl-service
    depends_on: [rabbitmq, redis]

  parse-service:
    build: ./services/parse-service
    depends_on: [rabbitmq, redis, mongo]

  dedup-service:
    build: ./services/dedup-service
    depends_on: [rabbitmq, redis]

  storage-service:
    build: ./services/storage-service
    depends_on: [mysql, mongo, redis]

  notify-service:
    build: ./services/notify-service
    depends_on: [rabbitmq]

  # --- 中间件 ---
  mysql:
    image: mysql:8.0
    volumes: ["mysql_data:/var/lib/mysql"]
    ports: ["3306:3306"]

  mongo:
    image: mongo:7.0
    volumes: ["mongo_data:/data/db"]
    ports: ["27017:27017"]

  redis:
    image: redis:7-alpine
    ports: ["6379:6379"]

  rabbitmq:
    image: rabbitmq:3.12-management
    ports: ["5672:5672", "15672:15672"]

  nginx:
    image: nginx:alpine
    ports: ["80:80", "443:443"]
    depends_on: [api]

volumes:
  mysql_data:
  mongo_data:
```

**服务器配置建议（单机）**：

| 配置项 | 最低 | 推荐 |
|--------|------|------|
| CPU | 4核 | 8核 |
| 内存 | 8GB | 16GB |
| 磁盘 | 100GB SSD | 500GB SSD |
| 带宽 | 5Mbps | 10Mbps |

### 6.2 阶段二：K8s 集群（规模化）

当日采集量超过 10万条或需要高可用时，迁移至 K8s 集群。

```
                    ┌──────────────────┐
                    │   Load Balancer  │
                    │   (云SLB/Nginx)  │
                    └────────┬────────┘
                             │
                    ┌────────▼────────┐
                    │   Ingress Ctrl  │
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                     │
  ┌─────▼──────┐   ┌─────────▼──────┐   ┌──────────▼──────┐
  │ API Pods   │   │ Scheduler Pods │   │ Worker Pods     │
  │ (2 rep)    │   │ (1 rep)        │   │ (按需HPA)       │
  └─────┬──────┘   └────────┬───────┘   └──────────┬──────┘
        │                   │                       │
        └───────────────────┼───────────────────────┘
                            │
        ┌───────────────────┼───────────────────────┐
        │                   │                       │
  ┌─────▼──────┐   ┌───────▼────────┐   ┌──────────▼──────┐
  │ MySQL      │   │ MongoDB       │   │ Redis Cluster   │
  │ (主从)     │   │ (副本集)      │   │ (3主3从)        │
  └────────────┘   └───────────────┘   └─────────────────┘
```

K8s 关键配置：

| 资源 | 配置 |
|------|------|
| API Deployment | 2 replicas, requests: 0.5C/512M, limits: 1C/1G |
| Worker Deployment | HPA: min=2, max=10, CPU>60% 扩容 |
| Scheduler Deployment | 1 replica (Leader Election) |
| RabbitMQ | StatefulSet, 3节点镜像队列 |
| PVC | MySQL/MongoDB 数据卷使用云盘 |

---

## 7. 目录结构规范

```
opc-monitor/
├── docker-compose.yml
├── Dockerfile
├── pyproject.toml                    # 项目依赖管理 (Poetry/PDM)
├── .env.example                      # 环境变量模板
│
├── services/                         # 各微服务
│   ├── api/                          # 应用服务层 API
│   │   ├── main.py
│   │   ├── routers/
│   │   ├── schemas/
│   │   └── dependencies/
│   │
│   ├── scheduler/                    # 任务调度服务
│   │   ├── scheduler.py
│   │   ├── jobs/
│   │   └── dag/
│   │
│   ├── search_monitor/              # 搜索引擎监控
│   │   ├── adapter/
│   │   │   ├── base.py
│   │   │   ├── baidu.py
│   │   │   ├── bing.py
│   │   │   └── sogou.py
│   │   ├── keyword_manager.py
│   │   ├── rate_limiter.py
│   │   └── orchestrator.py
│   │
│   ├── social_monitor/             # 社交媒体监控
│   │   ├── clients/
│   │   │   ├── wechat.py
│   │   │   ├── weibo.py
│   │   │   └── xiaohongshu.py
│   │   ├── whitelist.py
│   │   └── pre_filter.py
│   │
│   ├── crawl/                       # 网页抓取服务
│   │   ├── static_crawler.py        # Scrapy集成
│   │   ├── dynamic_renderer.py     # Playwright集成
│   │   ├── proxy_manager.py
│   │   └── disguise_engine.py
│   │
│   ├── parse/                       # 内容解析服务
│   │   ├── extractors/
│   │   │   ├── article_extractor.py
│   │   │   ├── metadata_extractor.py
│   │   │   └── media_extractor.py
│   │   ├── rules/                   # 站点特化规则
│   │   └── pipeline.py
│   │
│   ├── dedup/                       # 数据去重服务
│   │   ├── url_dedup.py
│   │   ├── simhash_dedup.py
│   │   └── window_manager.py
│   │
│   ├── storage/                     # 数据存储服务
│   │   ├── mysql_repo.py
│   │   ├── mongo_repo.py
│   │   ├── redis_cache.py
│   │   └── oss_client.py
│   │
│   └── notify/                      # 告警通知服务
│       ├── channels/
│       │   ├── wechat_robot.py
│       │   ├── email.py
│       │   └── sms.py
│       └── alert_rules.py
│
├── common/                          # 公共模块
│   ├── models/                      # 数据模型
│   ├── config.py                    # 配置管理
│   ├── logger.py                    # 日志配置
│   ├── mq.py                        # 消息队列封装
│   └── exceptions.py
│
├── migrations/                      # 数据库迁移
│   ├── mysql/
│   └── mongo/
│
├── tests/                           # 测试
│   ├── unit/
│   ├── integration/
│   └── conftest.py
│
├── scripts/                         # 运维脚本
│   ├── init_db.py
│   └── health_check.sh
│
├── deploy/                          # 部署配置
│   ├── docker/
│   ├── k8s/
│   └── nginx/
│
└── frontend/                        # 管理后台前端
    ├── src/
    ├── package.json
    └── vite.config.ts
```

---

## 8. 关键质量属性设计

### 8.1 可靠性

| 场景 | 保障措施 |
|------|---------|
| 服务崩溃 | Docker 自动重启 / K8s Pod Reschedule |
| 消息丢失 | RabbitMQ 持久化 + manual ack + DLQ |
| 数据库故障 | MySQL 主从 + MongoDB 副本集 + 自动故障转移 |
| 代理失效 | 代理池自动健康检查 + 备用服务商切换 |
| 解析失败 | 站点规则版本化 + 自动降级到通用解析器 + 告警 |

### 8.2 性能

| 指标 | 目标 |
|------|------|
| API 响应时间 | P95 < 200ms |
| 文章入库吞吐 | ≥ 1000 条/min |
| 搜索结果采集 | 单关键词 ≤ 5s |
| 网页抓取 | 并发 50 页，平均 ≤ 3s/页 |
| 去重判断延迟 | ≤ 10ms/条 |

### 8.3 安全性

| 措施 | 说明 |
|------|------|
| 通信加密 | 全链路 HTTPS / AMQPS |
| 数据加密 | 数据源认证信息 AES-256 加密存储 |
| 访问控制 | JWT + RBAC，API 粒度鉴权 |
| 敏感数据 | 日志脱敏，URL 中不记录敏感参数 |
| 代码安全 | 依赖定期扫描 (pip-audit / safety) |

### 8.4 可观测性

```
┌──────────────────────────────────────────────────────┐
│                   Observability Stack                  │
│                                                       │
│   Logging          Metrics            Tracing          │
│   (Loki/ELK)      (Prometheus)       (Jaeger/Tempo)   │
│       │                │                  │            │
│       └────────────────┼──────────────────┘            │
│                        │                               │
│               ┌────────▼────────┐                      │
│               │    Grafana      │                      │
│               │  (统一看板)     │                      │
│               └─────────────────┘                      │
└──────────────────────────────────────────────────────┘
```

- **日志**：结构化 JSON 日志，包含 trace_id，统一收集至 Loki
- **指标**：各服务暴露 `/metrics` 端点 (Prometheus 格式)
- **链路追踪**：trace_id 贯穿采集→解析→去重→存储全链路
- **看板**：Grafana 统一展示系统拓扑、任务状态、采集趋势、异常告警

---

## 9. 里程碑规划

| 阶段 | 周期 | 交付内容 |
|------|------|---------|
| P0 基础框架 | 2周 | 项目脚手架、Docker Compose、MySQL/Mongo/Redis/RabbitMQ 基础设施、公共模块 |
| P1 核心采集 | 3周 | 搜索引擎监控(百度/Bing)、网页抓取(Scrapy+Playwright)、内容解析 |
| P2 数据管道 | 2周 | 数据去重(SimHash)、数据存储服务、消息队列全链路打通 |
| P3 社交扩展 | 2周 | 微信公众号监控、微博监控、内容预过滤 |
| P4 管理后台 | 2周 | 关键词管理、任务管理、数据看板、统计报表 |
| P5 质量加固 | 1周 | 压测、告警规则完善、日志体系、文档 |

**总计：约12周（3个月）**

---

## 10. 风险与应对

| 风险 | 影响 | 应对措施 |
|------|------|---------|
| 搜索引擎反爬升级 | 采集成功率下降 | 多引擎降级 + 代理池扩容 + Playwright 模拟 |
| 第三方API限流/关闭 | 社交媒体数据中断 | 多数据源冗余 + 自建抓取降级方案 |
| 数据量超预期增长 | 存储和性能压力 | MongoDB 分片 + MySQL 读写分离 + 冷热数据分层 |
| 关键词匹配噪声大 | 数据质量下降 | 调整匹配阈值 + 引入分类模型精筛 |
| 服务单点故障 | 系统不可用 | K8s 调度 + RabbitMQ 镜像队列 + 数据库高可用 |
