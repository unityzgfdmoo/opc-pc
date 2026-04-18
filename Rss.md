# RSS订阅+规则解析数据采集系统设计方案

## 一、方案定位与适用场景分析

RSS订阅加规则解析方案是三种数据获取策略中技术门槛最低、实现周期最短的方案，特别适合资源有限的初创项目或个人开发者快速验证业务可行性。该方案的核心优势在于其规范化的数据接口和相对简单的技术实现复杂度，能够在较短时间内搭建起可用的数据采集系统并产出实际业务价值。

从技术特征来看，RSS（Really Simple Syndication）作为一种内容聚合标准，其数据结构经过规范化处理，标题、摘要、发布时间、原始链接等核心字段都以标准格式输出，这大大简化了数据解析的开发工作。同时，RSS源通常由目标网站的服务器主动推送而非被动响应爬取请求，因此对目标网站的访问压力较小，被封禁的风险也相对较低。这种友好的数据获取方式使得该方案特别适合作为多源数据采集体系中的稳定基础渠道。

然而，该方案的局限性同样明显。国内提供RSS输出服务的网站比例有限，特别是各级政府网站和基层政务平台，RSS覆盖率可能不足百分之三十。此外，RSS内容的更新频率由目标网站控制，通常存在数小时甚至更长时间的延迟，对于需要实时追踪政策动态的场景而言存在不足。因此，RSS订阅方案更适合定位为数据采集体系的基础渠道，与其他方案配合使用以实现更全面的数据覆盖。

## 二、系统架构设计

### 2.1 整体架构概述

RSS订阅加规则解析系统的整体架构采用经典的三层结构设计，自下而上分别是数据采集层、数据处理层和应用服务层。数据采集层负责定时获取各RSS源的更新内容；数据处理层承担RSS解析、内容清洗、规则匹配和数据存储等功能；应用服务层面向终端用户提供数据查询和展示接口。这种分层架构的优势在于职责清晰、模块独立，便于后续的功能扩展和技术升级。

在组件选型上，推荐采用Python作为核心开发语言。Python在数据采集领域拥有最成熟的生态系统，feedparser库提供了完善的RSS解析能力，requests库负责HTTP请求处理，APScheduler库实现定时任务调度，SQLAlchemy提供数据库抽象层。这种技术栈组合在开发效率和运行稳定性之间取得了良好平衡，同时也为后续引入其他数据采集方式预留了扩展空间。

消息队列在该架构中并非必选组件。对于中小规模的RSS采集系统，定时轮询加同步处理的模式通常能够满足需求，无需引入额外的消息中间件。只有当系统规模扩大、采集任务数量显著增长时，才需要考虑引入RabbitMQ等消息队列实现任务的异步处理和削峰填谷。

### 2.2 核心模块划分

系统可划分为以下六个核心功能模块，每个模块承担特定的功能职责，共同构成完整的数据采集处理链路。

RSS订阅管理模块负责维护RSS源的配置信息，包括订阅URL、更新频率、优先级分类等配置项。该模块提供可视化的管理界面，支持运维人员便捷地添加、编辑、暂停和删除订阅源。同时，该模块还负责RSS源的健康度监控，记录各订阅源的历史响应状态，在检测到异常时触发告警通知。

定时调度模块基于APScheduler实现精确的定时任务控制。该模块支持多种调度策略，包括固定间隔执行、cron表达式调度、指定时间点执行等模式。通过与订阅管理模块联动，该模块根据各订阅源的配置信息自动生成对应的采集任务，并控制任务的执行时机和并发数量。

RSS解析模块负责从RSS源获取原始XML数据并解析为结构化对象。feedparser库是该模块的核心依赖，它能够自动识别RSS 2.0、Atom 1.0、RDF等多种订阅格式，并提供统一的Python对象接口访问解析结果。该模块同时处理解析过程中的各类异常情况，如网络超时、XML格式错误、编码问题等。

内容处理模块负责对解析后的原始数据进行清洗和标准化处理。这包括HTML标签的清理、特殊字符的转换、日期格式的归一化、文本长度的截断等操作。该模块还实现关键词匹配规则，根据预设的关键词列表判断每条内容的相关程度，并添加分类标签和相关性评分。

数据存储模块提供与数据库交互的统一接口。推荐采用MySQL作为主数据库存储结构化的元数据信息，使用MongoDB存储原始的RSS XML内容和处理后的正文文本。该模块封装了数据的增删改查操作，并实现事务管理和异常回滚机制，保障数据的完整性和一致性。

数据服务模块面向应用层提供数据访问接口。该模块实现RESTful风格的API端点，支持按关键词、时间范围、分类标签等多维度查询数据。同时，该模块还负责数据的聚合统计，如各分类下的内容数量、每日更新趋势图等，便于运营人员了解系统运行状态。

## 三、RSS订阅源规划

### 3.1 政府官方订阅源

针对OPC政策资讯的采集需求，首先需要梳理政府官方的RSS订阅源。国务院及各部委网站通常提供较为规范的RSS输出，以下是值得重点关注的订阅源列表及其配置建议。

国务院政策文件库是国家级政策的权威发布渠道，RSS地址通常为ht tps://[www.gov.cn/zhengce/rss.htm](http://www.gov.cn/zhengce/rss.htm)，发布内容包括国务院文件、部门规章、政策解读等。建议设置较高的优先级和较短的更新间隔（如每四小时检查一次），确保第一时间获取国家级政策动态。

工业和信息化部网站提供工业和信息化领域的政策文件，RSS地址为ht tps://[www.miit.gov.cn/rss/index.htm](http://www.miit.gov.cn/rss/index.htm)。该网站与OPC创业扶持、人工智能发展等政策密切相关，是核心订阅源之一。

各地方政府网站是OPC政策落地的关键信息来源。建议重点关注以下城市的政府网站：杭州市人民政府网站（ht tps://[www.hangzhou.gov.cn/rss.htm](http://www.hangzhou.gov.cn/rss.htm)）、深圳市人民政府网站（ht tps://[www.sz.gov.cn/rss.htm](http://www.sz.gov.cn/rss.htm)）、上海市人民政府网站（ht tps://[www.shanghai.gov.cn/rss.htm](http://www.shanghai.gov.cn/rss.htm)）。这些城市均在积极推进OPC创业生态建设，是政策资讯的高产区域。

### 3.2 科技媒体订阅源

科技媒体和行业垂直网站是获取创业创新资讯的重要渠道。这些平台的RSS输出通常覆盖全面、更新及时，能够有效补充政府网站的覆盖范围。

创业邦（ht tps://[www.cyzone.cn/rss/](http://www.cyzone.cn/rss/)）是国内知名的创业服务平台，提供创业融资、公司动态、行业分析等内容。该网站的RSS更新频率较高，适合作为行业资讯的主要来源。

虎嗅网（ht tps://[www.huxiu.com/rss/](http://www.huxiu.com/rss/)）聚焦商业科技领域的深度报道，其RSS内容质量较高，适合追踪具有影响力的行业分析文章。

极客公园（ht tps://[www.geekpark.net/rss](http://www.geekpark.net/rss)）专注于科技产品和创新模式的报道，内容偏向技术视角，对于了解AI创业的技术趋势具有参考价值。

36氪（ht tps://36kr.com/feed）是科技创业领域的头部媒体，提供融资并购、公司财报、行业观察等全面资讯。其RSS更新频率高、内容覆盖面广。

### 3.3 微信公众号RSS化方案

微信公众号是政策资讯传播的重要渠道，但由于微信平台的封闭性，无法直接订阅微信公众号的RSS。不过，存在多种间接解决方案可以实现微信公众号内容的聚合获取。

即刻APP的公众号追踪功能是一个可行的替代方案。即刻平台支持用户订阅特定公众号的更新，并通过RSS输出。用户可以在即刻上创建相关话题的追踪任务，获取RSS格式的内容输出。这种方式的优势在于免费、易用，劣势在于内容覆盖取决于其他用户是否创建了对应的追踪任务。

RSSHub项目提供了将微信公众号转换为RSS格式的能力。RSSHub是一个开源项目，社区贡献者维护着众多网站的RSS生成规则，包括部分微信公众号。用户可以部署自建的RSSHub实例，为感兴趣的公众号生成RSS订阅源。这种方式需要一定的技术能力进行部署和维护，但能够获得更可控的内容来源。

第三方平台如Feed43、FiveFilters等提供了将网页转换为RSS的服务。用户可以尝试为微信公众号的文章列表页创建RSS规则，但微信公众号对外部访问的限制较严格，成功率可能不高。

## 四、技术实现详解

### 4.1 数据库设计

良好的数据库设计是系统稳定运行的基础。针对RSS订阅和规则解析的业务场景，推荐采用以下表结构设计方案。

sql



复制

```sql
-- 订阅源配置表
CREATE TABLE rss_sources (
    id INT PRIMARY KEY AUTO_INCREMENT COMMENT '主键ID',
    name VARCHAR(100) NOT NULL COMMENT '订阅源名称',
    url VARCHAR(500) NOT NULL UNIQUE COMMENT 'RSS地址',
    website_url VARCHAR(500) COMMENT '原始网站地址',
    category VARCHAR(50) DEFAULT 'general' COMMENT '分类：government/media/industry',
    priority INT DEFAULT 5 COMMENT '优先级1-10，数字越大优先级越高',
    update_interval INT DEFAULT 3600 COMMENT '更新间隔秒数',
    status TINYINT DEFAULT 1 COMMENT '状态：0禁用1启用',
    last_fetch_time DATETIME COMMENT '上次抓取时间',
    last_item_time DATETIME COMMENT '最新条目时间',
    error_count INT DEFAULT 0 COMMENT '连续错误次数',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_status_priority (status, priority),
    INDEX idx_last_fetch (last_fetch_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='RSS订阅源配置表';

-- 文章内容表
CREATE TABLE articles (
    id INT PRIMARY KEY AUTO_INCREMENT COMMENT '主键ID',
    title VARCHAR(500) NOT NULL COMMENT '文章标题',
    summary TEXT COMMENT '文章摘要',
    content LONGTEXT COMMENT '正文内容',
    url VARCHAR(500) NOT NULL UNIQUE COMMENT '原始链接',
    source_id INT NOT NULL COMMENT '来源订阅源ID',
    author VARCHAR(100) COMMENT '作者',
    published_at DATETIME COMMENT '发布时间',
    fetched_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '抓取时间',
    relevance_score INT DEFAULT 0 COMMENT '相关性评分',
    tags VARCHAR(500) COMMENT '标签，多个用逗号分隔',
    status TINYINT DEFAULT 1 COMMENT '状态：0待审核1已发布2已下架',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_published (published_at),
    INDEX idx_relevance (relevance_score),
    INDEX idx_source_status (source_id, status),
    FOREIGN KEY (source_id) REFERENCES rss_sources(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='文章内容表';

-- 关键词规则表
CREATE TABLE keyword_rules (
    id INT PRIMARY KEY AUTO_INCREMENT,
    keyword VARCHAR(100) NOT NULL COMMENT '关键词',
    match_type ENUM('exact', 'contains', 'regex') DEFAULT 'contains' COMMENT '匹配类型',
    category VARCHAR(50) COMMENT '关联分类',
    weight INT DEFAULT 1 COMMENT '匹配权重',
    status TINYINT DEFAULT 1 COMMENT '状态',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='关键词规则表';

-- 采集日志表
CREATE TABLE fetch_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    source_id INT COMMENT '订阅源ID',
    fetch_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    item_count INT DEFAULT 0 COMMENT '获取条目数',
    new_count INT DEFAULT 0 COMMENT '新增条目数',
    duration_ms INT COMMENT '执行时长毫秒',
    status TINYINT COMMENT '状态：0失败1成功',
    error_message TEXT COMMENT '错误信息',
    INDEX idx_fetch_time (fetch_time),
    INDEX idx_source_time (source_id, fetch_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='采集日志表';
```

### 4.2 核心代码实现

以下是系统核心功能的Python实现代码，采用模块化设计，便于理解和扩展。

python



复制

```python
# -*- coding: utf-8 -*-
"""
RSS订阅采集系统核心模块
"""

import feedparser
import requests
from datetime import datetime
from typing import List, Optional, Dict, Any
from dataclasses import dataclass
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.dialects.mysql import LONGTEXT
from apscheduler.schedulers.blocking import BlockingScheduler
import logging
import re
import html
from urllib.parse import urlparse

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# 数据库配置
DATABASE_URL = "mysql+pymysql://user:password@localhost:3306/rss_collector"
Base = declarative_base()

# 数据库模型定义
class RssSource(Base):
    __tablename__ = 'rss_sources'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    url = Column(String(500), nullable=True, unique=True)
    website_url = Column(String(500))
    category = Column(String(50), default='general')
    priority = Column(Integer, default=5)
    update_interval = Column(Integer, default=3600)
    status = Column(Integer, default=1)
    last_fetch_time = Column(DateTime)
    last_item_time = Column(DateTime)
    error_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

class Article(Base):
    __tablename__ = 'articles'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    title = Column(String(500), nullable=False)
    summary = Column(Text)
    content = Column(LONGTEXT)
    url = Column(String(500), nullable=True, unique=True)
    source_id = Column(Integer)
    author = Column(String(100))
    published_at = Column(DateTime)
    fetched_at = Column(DateTime, default=datetime.now)
    relevance_score = Column(Integer, default=0)
    tags = Column(String(500))
    status = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.now)
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now)

class KeywordRule(Base):
    __tablename__ = 'keyword_rules'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    keyword = Column(String(100), nullable=False)
    match_type = Column(String(20), default='contains')
    category = Column(String(50))
    weight = Column(Integer, default=1)
    status = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.now)

class FetchLog(Base):
    __tablename__ = 'fetch_logs'
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    source_id = Column(Integer)
    fetch_time = Column(DateTime, default=datetime.now)
    item_count = Column(Integer, default=0)
    new_count = Column(Integer, default=0)
    duration_ms = Column(Integer)
    status = Column(Integer)
    error_message = Column(Text)


@dataclass
class ParsedArticle:
    """解析后的文章数据结构"""
    title: str
    url: str
    summary: Optional[str] = None
    content: Optional[str] = None
    author: Optional[str] = None
    published_at: Optional[datetime] = None
    source_name: Optional[str] = None
    source_url: Optional[str] = None


class RssParser:
    """RSS解析器核心类"""
    
    def __init__(self, timeout: int = 30):
        self.timeout = timeout
        self.headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/rss+xml, application/xml, text/xml, */*',
        }
    
    def fetch_feed(self, url: str) -> Optional[feedparser.FeedParserDict]:
        """
        获取并解析RSS源
        
        Args:
            url: RSS订阅地址
            
        Returns:
            解析后的Feed对象，失败返回None
        """
        try:
            logger.info(f"开始获取RSS源: {url}")
            response = requests.get(url, headers=self.headers, timeout=self.timeout)
            response.raise_for_status()
            
            # 自动检测编码
            content = response.content
            if response.encoding.lower() != 'utf-8' and response.apparent_encoding:
                content = response.content.decode(response.apparent_encoding, errors='replace')
            else:
                content = response.content.decode('utf-8', errors='replace')
            
            feed = feedparser.parse(content)
            
            if feed.bozo:
                logger.warning(f"RSS解析存在警告: {url}, 错误: {feed.bozo_exception}")
            
            logger.info(f"成功获取RSS源: {url}, 包含 {len(feed.entries)} 个条目")
            return feed
            
        except requests.Timeout:
            logger.error(f"RSS源获取超时: {url}")
            return None
        except requests.RequestException as e:
            logger.error(f"RSS源获取失败: {url}, 错误: {e}")
            return None
        except Exception as e:
            logger.error(f"RSS解析异常: {url}, 错误: {e}")
            return None
    
    def parse_entry(self, entry: feedparser.FeedParserDict, 
                    source_name: str = None, 
                    source_url: str = None) -> Optional[ParsedArticle]:
        """
        解析单个RSS条目
        
        Args:
            entry: feedparser的条目对象
            source_name: 来源名称
            source_url: 来源网站URL
            
        Returns:
            ParsedArticle对象
        """
        try:
            # 提取标题
            title = entry.get('title', '')
            title = self._clean_html(title)
            
            # 提取链接
            url = entry.get('link', '')
            if not url:
                # 尝试从alternate链接获取
                if hasattr(entry, 'links'):
                    for link in entry.links:
                        if link.get('rel') == 'alternate':
                            url = link.get('href', '')
                            break
            
            if not url:
                logger.warning(f"条目缺少链接，跳过: {title}")
                return None
            
            # 提取摘要/正文
            summary = None
            content = None
            
            if hasattr(entry, 'summary'):
                summary = self._clean_html(entry.summary)
            elif hasattr(entry, 'description'):
                summary = self._clean_html(entry.description)
            
            if hasattr(entry, 'content'):
                # content字段是列表，取第一个元素
                if entry.content and len(entry.content) > 0:
                    content = self._clean_html(entry.content[0].value)
            
            # 提取作者
            author = entry.get('author', entry.get('author_detail', {}).get('name'))
            
            # 提取发布时间
            published_at = None
            if hasattr(entry, 'published_parsed') and entry.published_parsed:
                published_at = datetime(*entry.published_parsed[:6])
            elif hasattr(entry, 'updated_parsed') and entry.updated_parsed:
                published_at = datetime(*entry.updated_parsed[:6])
            
            return ParsedArticle(
                title=title,
                url=url,
                summary=summary,
                content=content,
                author=author,
                published_at=published_at,
                source_name=source_name,
                source_url=source_url
            )
            
        except Exception as e:
            logger.error(f"解析条目异常: {e}")
            return None
    
    def _clean_html(self, text: str) -> str:
        """
        清理HTML标签和特殊字符
        """
        if not text:
            return ''
        
        # 解码HTML实体
        text = html.unescape(text)
        
        # 去除HTML标签
        text = re.sub(r'<[^>]+>', '', text)
        
        # 去除多余空白
        text = re.sub(r'\s+', ' ', text)
        
        # 去除特殊字符
        text = text.replace('\xa0', ' ').replace('\u200b', '')
        
        return text.strip()


class ContentProcessor:
    """内容处理器：关键词匹配、相关性计算"""
    
    # OPC相关关键词库
    OPC_KEYWORDS = [
        'OPC', '一人公司', '单人创业', '单人多公司',
        '人工智能OPC', 'AI创业', '智能体创业',
        '创业扶持', '创业补贴', '创业政策',
        '创新创业', '创业孵化', '创业载体'
    ]
    
    # 地域关键词
    REGION_KEYWORDS = [
        '杭州', '深圳', '上海', '北京', '广州', '成都',
        '武汉', '南京', '苏州', '宁波', '青岛', '厦门',
        '上城区', '临港', '前海', '中关村', '张江'
    ]
    
    def __init__(self):
        self.keyword_weights = {}
    
    def calculate_relevance(self, article: ParsedArticle) -> tuple[int, List[str]]:
        """
        计算文章相关性评分和标签
        
        Args:
            article: 解析后的文章对象
            
        Returns:
            (相关性评分, 标签列表)
        """
        score = 0
        tags = []
        
        text = f"{article.title} {article.summary or ''} {article.content or ''}".lower()
        
        # 核心关键词匹配
        for keyword in self.OPC_KEYWORDS:
            if keyword.lower() in text:
                score += 10
                if keyword not in tags:
                    tags.append(keyword)
        
        # 地域关键词匹配
        for region in self.REGION_KEYWORDS:
            if region in text:
                score += 5
                if region not in tags:
                    tags.append(region)
        
        # 来源权威性加分
        if article.source_name:
            authoritative_sources = ['gov.cn', '政府', '发布', '官方']
            for auth in authoritative_sources:
                if auth in article.source_name.lower() or auth in (article.source_url or ''):
                    score += 20
                    if '权威来源' not in tags:
                        tags.append('权威来源')
                    break
        
        # 政策文件特征检测
        policy_patterns = [
            r'关于.*的通知',
            r'.*实施方案',
            r'若干措施',
            r'管理办法',
            r'扶持政策'
        ]
        for pattern in policy_patterns:
            if re.search(pattern, article.title):
                score += 15
                if '政策文件' not in tags:
                    tags.append('政策文件')
                break
        
        return score, tags


class RssCollector:
    """RSS采集器主类"""
    
    def __init__(self, db_url: str):
        self.db_url = db_url
        self.engine = create_engine(db_url, pool_pre_ping=True, pool_recycle=3600)
        self.Session = sessionmaker(bind=self.engine)
        self.parser = RssParser()
        self.processor = ContentProcessor()
        self.scheduler = BlockingScheduler()
    
    def init_database(self):
        """初始化数据库表"""
        Base.metadata.create_all(self.engine)
        logger.info("数据库初始化完成")
    
    def add_source(self, name: str, url: str, category: str = 'general',
                   priority: int = 5, update_interval: int = 3600,
                   website_url: str = None) -> bool:
        """
        添加RSS订阅源
        
        Args:
            name: 订阅源名称
            url: RSS地址
            category: 分类
            priority: 优先级
            update_interval: 更新间隔（秒）
            website_url: 原始网站地址
            
        Returns:
            是否成功
        """
        session = self.Session()
        try:
            # 检查是否已存在
            existing = session.query(RssSource).filter(
                RssSource.url == url
            ).first()
            
            if existing:
                logger.warning(f"订阅源已存在: {url}")
                return False
            
            source = RssSource(
                name=name,
                url=url,
                website_url=website_url,
                category=category,
                priority=priority,
                update_interval=update_interval
            )
            session.add(source)
            session.commit()
            logger.info(f"成功添加订阅源: {name}")
            return True
            
        except Exception as e:
            session.rollback()
            logger.error(f"添加订阅源失败: {e}")
            return False
        finally:
            session.close()
    
    def fetch_source(self, source_id: int) -> tuple[int, int]:
        """
        获取单个订阅源的更新
        
        Args:
            source_id: 订阅源ID
            
        Returns:
            (获取条目数, 新增条目数)
        """
        session = self.Session()
        start_time = datetime.now()
        item_count = 0
        new_count = 0
        
        try:
            source = session.query(RssSource).filter(
                RssSource.id == source_id
            ).first()
            
            if not source or source.status != 1:
                return (0, 0)
            
            feed = self.parser.fetch_feed(source.url)
            if not feed:
                source.error_count += 1
                session.commit()
                return (0, 0)
            
            source.error_count = 0
            item_count = len(feed.entries)
            
            for entry in feed.entries:
                article_data = self.parser.parse_entry(
                    entry, source.name, source.website_url
                )
                
                if not article_data:
                    continue
                
                # 检查是否已存在
                existing = session.query(Article).filter(
                    Article.url == article_data.url
                ).first()
                
                if existing:
                    continue
                
                # 计算相关性
                relevance, tags = self.processor.calculate_relevance(article_data)
                
                # 创建文章记录
                article = Article(
                    title=article_data.title,
                    summary=article_data.summary,
                    content=article_data.content,
                    url=article_data.url,
                    source_id=source.id,
                    author=article_data.author,
                    published_at=article_data.published_at,
                    relevance_score=relevance,
                    tags=','.join(tags)
                )
                session.add(article)
                new_count += 1
            
            # 更新订阅源状态
            source.last_fetch_time = start_time
            if feed.entries and len(feed.entries) > 0:
                latest = feed.entries[0]
                if hasattr(latest, 'published_parsed') and latest.published_parsed:
                    source.last_item_time = datetime(*latest.published_parsed[:6])
            
            session.commit()
            
            # 记录日志
            duration = int((datetime.now() - start_time).total_seconds() * 1000)
            log = FetchLog(
                source_id=source.id,
                item_count=item_count,
                new_count=new_count,
                duration_ms=duration,
                status=1
            )
            session.add(log)
            session.commit()
            
            logger.info(f"订阅源 {source.name} 采集完成: 获取{item_count}条, 新增{new_count}条")
            
        except Exception as e:
            duration = int((datetime.now() - start_time).total_seconds() * 1000)
            log = FetchLog(
                source_id=source_id,
                duration_ms=duration,
                status=0,
                error_message=str(e)
            )
            session.add(log)
            session.commit()
            logger.error(f"订阅源 {source_id} 采集失败: {e}")
            
        finally:
            session.close()
        
        return (item_count, new_count)
    
    def fetch_all_sources(self):
        """获取所有启用的订阅源"""
        session = self.Session()
        try:
            sources = session.query(RssSource).filter(
                RssSource.status == 1
            ).order_by(RssSource.priority.desc()).all()
            
            total_items = 0
            total_new = 0
            
            for source in sources:
                items, new = self.fetch_source(source.id)
                total_items += items
                total_new += new
            
            logger.info(f"本次采集完成: 共获取{total_items}条, 新增{total_new}条")
            
        finally:
            session.close()
    
    def setup_scheduler(self):
        """配置定时任务"""
        # 每小时执行一次全量采集
        self.scheduler.add_job(
            self.fetch_all_sources,
            'interval',
            minutes=30,
            id='fetch_all',
            name='全量采集任务'
        )
        logger.info("定时任务配置完成")
    
    def start(self):
        """启动采集系统"""
        self.init_database()
        self.setup_scheduler()
        logger.info("RSS采集系统启动")
        self.scheduler.start()


# 使用示例
if __name__ == '__main__':
    collector = RssCollector(DATABASE_URL)
    
    # 添加订阅源示例
    sources = [
        {
            'name': '国务院政策文件',
            'url': 'http://www.gov.cn/zhengce/rss.htm',
            'category': 'government',
            'priority': 10,
            'update_interval': 14400,
            'website_url': 'http://www.gov.cn'
        },
        {
            'name': '工业和信息化部',
            'url': 'http://www.miit.gov.cn/rss/index.htm',
            'category': 'government',
            'priority': 9,
            'update_interval': 14400,
            'website_url': 'http://www.miit.gov.cn'
        },
        {
            'name': '杭州市人民政府',
            'url': 'http://www.hangzhou.gov.cn/rss.htm',
            'category': 'government',
            'priority': 8,
            'update_interval': 14400,
            'website_url': 'http://www.hangzhou.gov.cn'
        },
        {
            'name': '创业邦',
            'url': 'https://www.cyzone.cn/rss/',
            'category': 'media',
            'priority': 6,
            'update_interval': 7200,
            'website_url': 'https://www.cyzone.cn'
        },
        {
            'name': '虎嗅网',
            'url': 'https://www.huxiu.com/rss/',
            'category': 'media',
            'priority': 5,
            'update_interval': 7200,
            'website_url': 'https://www.huxiu.com'
        },
    ]
    
    for source in sources:
        collector.add_source(**source)
    
    # 立即执行一次采集
    collector.fetch_all_sources()
```

### 4.3 规则引擎设计

规则引擎是实现灵活内容匹配和处理的核心组件。一个设计良好的规则引擎应当支持多种匹配模式、便于动态配置，并且能够高效地执行大规模规则匹配。

规则类型设计方面，推荐支持以下几种匹配模式。精确匹配模式要求关键词与文本完全一致，适用于专有名词或术语的识别，如"OPC"、"一人公司"等。包含匹配模式要求关键词出现在文本任意位置即可，适用于通用词汇的识别。正则表达式模式支持复杂的匹配规则，适用于模式化的内容识别，如政策文件标题通常遵循"关于xxx的通知"等固定格式。邻近匹配模式要求多个关键词出现在一定距离范围内，适用于组合概念的识别，如"人工智能"和"创业"出现在较近位置时判定为高相关性。

规则配置表设计如下所示，通过数据库存储规则配置，支持动态添加、修改和禁用规则，无需修改代码即可调整匹配逻辑。

sql



复制

```sql
-- 扩展关键词规则表
CREATE TABLE keyword_rules (
    id INT PRIMARY KEY AUTO_INCREMENT,
    keyword VARCHAR(100) NOT NULL COMMENT '关键词或正则表达式',
    match_type ENUM('exact', 'contains', 'regex', 'proximity') DEFAULT 'contains' 
        COMMENT '匹配类型：精确/包含/正则/邻近',
    category VARCHAR(50) COMMENT '关联分类标签',
    weight INT DEFAULT 1 COMMENT '匹配权重分数',
    proximity_distance INT DEFAULT 50 COMMENT '邻近匹配距离（字符数）',
    proximity_keywords VARCHAR(500) COMMENT '邻近匹配的另一关键词',
    status TINYINT DEFAULT 1 COMMENT '状态：0禁用1启用',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_match_type (match_type),
    INDEX idx_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 规则组配置表
CREATE TABLE rule_groups (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL COMMENT '规则组名称',
    description VARCHAR(500) COMMENT '规则组描述',
    rules TEXT COMMENT '包含的规则ID列表，JSON格式',
    min_score INT DEFAULT 0 COMMENT '触发该规则组的最低分数',
    action ENUM('include', 'exclude', 'tag') DEFAULT 'include' 
        COMMENT '匹配后的动作：包含/排除/打标签',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 插入示例规则
INSERT INTO keyword_rules (keyword, match_type, category, weight) VALUES
-- 核心概念关键词
('OPC', 'contains', '核心概念', 15),
('一人公司', 'contains', '核心概念', 15),
('单人创业', 'contains', '核心概念', 12),
('单人成军', 'contains', '核心概念', 10),
('AI创业', 'contains', 'AI相关', 10),
('人工智能创业', 'contains', 'AI相关', 12),

-- 政策文件类型
('关于', 'contains', '政策文件', 8),
('通知', 'contains', '政策文件', 5),
('实施方案', 'contains', '政策文件', 10),
('若干措施', 'contains', '政策文件', 10),
('管理办法', 'contains', '政策文件', 8),

-- 地域关键词
('杭州', 'contains', '地域', 5),
('深圳', 'contains', '地域', 5),
('上海', 'contains', '地域', 5),
('武汉', 'contains', '地域', 5),
('中关村', 'contains', '地域', 5),
('前海', 'contains', '地域', 5),
('临港', 'contains', '地域', 5);

-- 政策文件识别正则规则
INSERT INTO keyword_rules (keyword, match_type, category, weight) VALUES
('关于.{0,30}的通知', 'regex', '政策文件', 20),
('关于.{0,30}的实施意见', 'regex', '政策文件', 20),
('若干措施|扶持政策|支持政策', 'regex', '政策文件', 15);
```

规则执行器的Python实现代码如下所示，该执行器负责加载配置规则、对输入文本进行匹配计算，并输出匹配结果。

python



复制

```python
import re
from typing import List, Dict, Tuple, Optional
from dataclasses import dataclass
from sqlalchemy.orm import Session

@dataclass
class MatchResult:
    """匹配结果"""
    keyword: str
    match_type: str
    category: str
    weight: int
    matched_text: str
    position: int

class RuleEngine:
    """规则引擎"""
    
    def __init__(self, session: Session):
        self.session = session
        self.rules = []
        self._load_rules()
    
    def _load_rules(self):
        """从数据库加载规则"""
        from models import KeywordRule
        rules = self.session.query(KeywordRule).filter(
            KeywordRule.status == 1
        ).all()
        
        self.rules = []
        for rule in rules:
            rule_item = {
                'id': rule.id,
                'keyword': rule.keyword,
                'match_type': rule.match_type,
                'category': rule.category,
                'weight': rule.weight,
                'proximity_distance': rule.proximity_distance,
                'proximity_keywords': rule.proximity_keywords,
                'compiled_pattern': None
            }
            
            # 预编译正则表达式
            if rule.match_type == 'regex':
                try:
                    rule_item['compiled_pattern'] = re.compile(rule.keyword)
                except re.error:
                    logger.warning(f"正则表达式编译失败: {rule.keyword}")
            
            self.rules.append(rule_item)
        
        logger.info(f"加载了 {len(self.rules)} 条规则")
    
    def match(self, text: str) -> Tuple[int, List[MatchResult], Dict[str, int]]:
        """
        对文本进行规则匹配
        
        Args:
            text: 待匹配的文本
            
        Returns:
            (总分, 匹配结果列表, 按分类统计的分数)
        """
        if not text:
            return (0, [], {})
        
        text_lower = text.lower()
        total_score = 0
        results = []
        category_scores = {}
        
        for rule in self.rules:
            keyword = rule['keyword']
            match_type = rule['match_type']
            
            # 精确匹配
            if match_type == 'exact':
                if keyword.lower() in text_lower:
                    score = rule['weight']
                    total_score += score
                    category_scores[rule['category']] = \
                        category_scores.get(rule['category'], 0) + score
                    results.append(MatchResult(
                        keyword=keyword,
                        match_type=match_type,
                        category=rule['category'],
                        weight=score,
                        matched_text=keyword,
                        position=text_lower.find(keyword.lower())
                    ))
            
            # 包含匹配
            elif match_type == 'contains':
                if keyword in text:
                    score = rule['weight']
                    total_score += score
                    category_scores[rule['category']] = \
                        category_scores.get(rule['category'], 0) + score
                    results.append(MatchResult(
                        keyword=keyword,
                        match_type=match_type,
                        category=rule['category'],
                        weight=score,
                        matched_text=keyword,
                        position=text.find(keyword)
                    ))
            
            # 正则匹配
            elif match_type == 'regex' and rule['compiled_pattern']:
                for match in rule['compiled_pattern'].finditer(text):
                    score = rule['weight']
                    total_score += score
                    category_scores[rule['category']] = \
                        category_scores.get(rule['category'], 0) + score
                    results.append(MatchResult(
                        keyword=keyword,
                        match_type=match_type,
                        category=rule['category'],
                        weight=score,
                        matched_text=match.group(),
                        position=match.start()
                    ))
            
            # 邻近匹配
            elif match_type == 'proximity':
                proximity_kw = rule['proximity_keywords']
                if proximity_kw and proximity_kw in text:
                    pos1 = text.find(keyword)
                    pos2 = text.find(proximity_kw)
                    distance = abs(pos1 - pos2) if pos1 >= 0 and pos2 >= 0 else 999
                    
                    if distance <= rule['proximity_distance']:
                        score = rule['weight'] * 2  # 邻近匹配加权
                        total_score += score
                        category_scores[rule['category']] = \
                            category_scores.get(rule['category'], 0) + score
                        results.append(MatchResult(
                            keyword=f"{keyword}+{proximity_kw}",
                            match_type=match_type,
                            category=rule['category'],
                            weight=score,
                            matched_text=f"{keyword}...{proximity_kw}",
                            position=min(pos1, pos2)
                        ))
        
        return (total_score, results, category_scores)
    
    def get_tags(self, results: List[MatchResult]) -> List[str]:
        """
        根据匹配结果生成标签
        
        Args:
            results: 匹配结果列表
            
        Returns:
            标签列表
        """
        tags = []
        for result in results:
            if result.category and result.category not in tags:
                # 过滤掉通用分类
                if result.category not in ['其他', 'general']:
                    tags.append(result.category)
        return tags
```