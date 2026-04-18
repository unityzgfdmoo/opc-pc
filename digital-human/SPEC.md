# Digital Human Project - 数字人项目

## 1. Concept & Vision

一个专业的Web数字人演示系统，具备实时对话能力的虚拟主播形象。采用2.5D写实风格数字人，支持语音合成、唇形同步、表情动画和身体动作。整体风格现代科技感，界面简洁专业，展示数字人技术的核心能力。

## 2. Design Language

### Aesthetic Direction
- 暗色科技风格，蓝色霓虹点缀
- 全息投影质感，粒子背景效果
- 毛玻璃卡片设计

### Color Palette
- Primary: `#6366f1` (靛蓝)
- Secondary: `#8b5cf6` (紫色)
- Accent: `#22d3ee` (青色)
- Background: `#0f172a` (深蓝黑)
- Surface: `#1e293b` (卡片背景)
- Text Primary: `#f1f5f9`
- Text Secondary: `#94a3b8`

### Typography
- Headings: "Orbitron", sans-serif (科技感)
- Body: "Inter", sans-serif

### Motion Philosophy
- 数字人微表情：眨眼、眉毛动作、唇形同步
- 身体动作：呼吸感微动、手势动画
- UI过渡：300ms ease-out
- 背景粒子：持续漂浮动画

## 3. Layout & Structure

### 主界面布局
```
┌─────────────────────────────────────────────┐
│  Header: Logo + 项目标题                     │
├────────────────────────┬────────────────────┤
│                        │  Control Panel     │
│   Digital Human        │  - 表情选择        │
│   Canvas Area          │  - 动作选择        │
│   (主展示区)            │  - 语音输入        │
│                        │  - 预设台词        │
├────────────────────────┴────────────────────┤
│  状态栏: 当前状态 + 技术参数显示              │
└─────────────────────────────────────────────┘
```

### 响应式策略
- Desktop: 双栏布局
- Tablet/Mobile: 单栏堆叠

## 4. Features & Interactions

### 核心功能

#### 4.1 数字人渲染
- Canvas 2D渲染写实风格数字人
- 支持面部细节：眼睛、眉毛、鼻子、嘴唇
- 身体上半部分显示
- 微妙的呼吸动画

#### 4.2 唇形同步 (Lip Sync)
- 基于语音频谱分析
- 支持元音音素识别 (a, e, i, o, u)
- 5种基本口型状态 + 过渡动画

#### 4.3 表情系统
- 6种基础表情：neutral, happy, sad, surprised, angry, thinking
- 表情强度可调 (0-100%)
- 平滑的表情过渡

#### 4.4 身体动画
- 3种待机动作：idle1, idle2, idle3
- 4种手势动作：wave, point, nod, shrug
- 呼吸效果始终开启

#### 4.5 语音合成 (TTS)
- Web Speech API 集成
- 中文语音支持
- 语速和音调可调

#### 4.6 对话交互
- 预设问答库
- 自定义输入文本
- 打字机效果显示文字

### 交互细节
- 表情/动作按钮：hover时发光，click时触发
- 输入框：聚焦时边框高亮
- 开始对话：数字人开始说话+唇形同步
- 停止按钮：立即停止当前动作和语音

## 5. Component Inventory

### 5.1 DigitalHumanCanvas
- 尺寸: 400x500px (可响应缩放)
- 包含: 面部、身体、背景光晕
- 状态: speaking, idle, listening

### 5.2 ControlPanel
- 毛玻璃卡片容器
- 包含表情选择器、动作选择器、输入区域

### 5.3 ExpressionSelector
- 6个表情缩略图按钮
- 选中状态: 发光边框
- Hover: 放大1.1x + 阴影

### 5.4 ActionSelector
- 7个动作按钮 (idle x3 + gesture x4)
- 分组显示：待机/手势
- 激活状态高亮

### 5.5 SpeechInput
- Textarea输入框
- TTS参数滑块 (速度/音调)
- 播放/停止按钮

### 5.6 PresetButtons
- 5个预设对话按钮
- 点击直接触发数字人回复

### 5.7 StatusBar
- 当前状态指示 (说话中/待机/聆听)
- FPS显示
- 唇形同步状态

## 6. Technical Approach

### 技术栈
- 纯HTML5 + CSS3 + Vanilla JavaScript
- Canvas 2D API 渲染
- Web Speech API (TTS)
- Web Audio API (音频分析)

### 架构设计
```
digital-human/
├── index.html          # 主页面
├── SPEC.md            # 项目规范
├── css/
│   └── style.css      # 样式文件
└── js/
    ├── main.js        # 入口和初始化
    ├── renderer.js    # Canvas渲染引擎
    ├── face.js        # 面部渲染和动画
    ├── body.js        # 身体渲染和动画
    ├── lipSync.js     # 唇形同步系统
    ├── expressions.js  # 表情系统
    ├── gestures.js    # 手势系统
    ├── tts.js         # 语音合成控制
    └── dialogue.js    # 对话系统
```

### 数字人渲染层次
1. 背景光晕层
2. 身体层
3. 面部底层 (皮肤)
4. 面部特征层 (眼睛、眉毛、鼻子、嘴唇)
5. 表情叠加层
6. 前方光效层

### 唇形同步算法
- 使用Web Audio API获取音频数据
- 分析频谱能量判断元音
- 映射到5种口型: A, E, I, O, U (加闭唇)
- 平滑插值过渡

### 动画系统
- requestAnimationFrame 主循环
- 时间戳差分计算
- 表情/动作使用关键帧插值
