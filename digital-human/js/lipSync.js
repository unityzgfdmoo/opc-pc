/**
 * LipSync - 唇形同步系统
 * 基于 Web Audio API 分析音频，驱动数字人唇形
 */

export class LipSync {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.dataArray = null;
        this.isActive = false;

        // 音素映射
        this.visemes = ['closed', 'A', 'E', 'I', 'O', 'U'];

        // 当前口型
        this.currentViseme = 'closed';

        // 插值相关
        this.targetViseme = 'closed';
        this.currentVisemeIndex = 0;
        this.blendFactor = 0;
        this.blendSpeed = 0.15;

        // 动画相关
        this.lastUpdateTime = 0;
        this.updateInterval = 50; // ms

        // 回调函数
        this.onVisemeChange = null;

        // 模拟模式（当没有真实音频分析时）
        this.simulationMode = true;
        this.simulationTime = 0;
        this.simulationText = '';
        this.simulationIndex = 0;
        this.simulationCharsPerMs = 0.005; // 每毫秒处理的字符数
    }

    /**
     * 初始化音频上下文
     */
    init() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 256;
            this.analyser.smoothingTimeConstant = 0.8;

            const bufferLength = this.analyser.frequencyBinCount;
            this.dataArray = new Uint8Array(bufferLength);

            this.isActive = true;
            console.log('LipSync: Audio context initialized');
        } catch (error) {
            console.warn('LipSync: Web Audio API not available, using simulation mode');
            this.simulationMode = true;
            this.isActive = true;
        }
    }

    /**
     * 设置音频源（可选，用于真实音频分析）
     */
    setAudioSource(audioElement) {
        if (!this.audioContext || !audioElement) return;

        try {
            const source = this.audioContext.createMediaElementSource(audioElement);
            source.connect(this.analyser);
            this.analyser.connect(this.audioContext.destination);
            this.simulationMode = false;
        } catch (error) {
            console.warn('LipSync: Could not connect audio source');
            this.simulationMode = true;
        }
    }

    /**
     * 开始唇形同步
     */
    start(text) {
        this.simulationText = text;
        this.simulationIndex = 0;
        this.simulationTime = 0;
        this.isActive = true;

        // 估算朗读时间
        const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
        const totalDuration = chineseChars * 400; // 约400ms每字
        this.simulationCharsPerMs = text.length / totalDuration;
    }

    /**
     * 停止唇形同步
     */
    stop() {
        this.isActive = false;
        this.targetViseme = 'closed';
        this.currentViseme = 'closed';

        if (this.onVisemeChange) {
            this.onVisemeChange('closed');
        }
    }

    /**
     * 更新唇形（每帧调用）
     */
    update(timestamp) {
        if (!this.isActive) {
            this.currentViseme = 'closed';
            return 'closed';
        }

        if (this.simulationMode) {
            return this.updateSimulation(timestamp);
        } else {
            return this.updateAudioAnalysis();
        }
    }

    /**
     * 模拟模式更新
     */
    updateSimulation(timestamp) {
        const deltaTime = timestamp - this.lastUpdateTime;

        if (deltaTime >= this.updateInterval && this.simulationIndex < this.simulationText.length) {
            this.lastUpdateTime = timestamp;

            // 获取下一个字符
            const char = this.simulationText[this.simulationIndex];
            this.targetViseme = this.charToViseme(char);
            this.simulationIndex += 2; // 每帧处理2个字符
        }

        // 平滑过渡到目标口型
        this.currentViseme = this.interpolateViseme(this.targetViseme, 0.2);

        // 如果所有字符处理完，慢慢恢复闭嘴
        if (this.simulationIndex >= this.simulationText.length) {
            this.targetViseme = 'closed';
            this.currentViseme = this.interpolateViseme('closed', 0.1);
        }

        if (this.onVisemeChange) {
            this.onVisemeChange(this.currentViseme);
        }

        return this.currentViseme;
    }

    /**
     * 音频分析模式更新
     */
    updateAudioAnalysis() {
        if (!this.analyser) return 'closed';

        this.analyser.getByteFrequencyData(this.dataArray);

        // 分析频谱
        const viseme = this.analyzeFrequencyData();

        // 平滑过渡
        this.currentViseme = this.interpolateViseme(viseme, 0.3);

        if (this.onVisemeChange) {
            this.onVisemeChange(this.currentViseme);
        }

        return this.currentViseme;
    }

    /**
     * 分析频谱数据判断口型
     */
    analyzeFrequencyData() {
        if (!this.dataArray) return 'closed';

        // 计算频率段能量
        const lowFreq = this.getFrequencyRange(0, 4);      // 低频 - 元音
        const midFreq = this.getFrequencyRange(4, 8);      // 中频
        const highFreq = this.getFrequencyRange(8, 16);   // 高频 - 清辅音

        // 判断元音类型
        if (lowFreq > 150) {
            if (midFreq > lowFreq * 0.7) {
                return 'O'; // 圆唇元音
            }
            return 'A';
        } else if (midFreq > 100) {
            if (highFreq > 80) {
                return 'I'; // 擦音
            }
            return 'E';
        } else if (highFreq > 60) {
            return 'U';
        }

        return 'closed';
    }

    /**
     * 获取频率范围能量
     */
    getFrequencyRange(start, end) {
        let sum = 0;
        for (let i = start; i < end && i < this.dataArray.length; i++) {
            sum += this.dataArray[i];
        }
        return sum / (end - start);
    }

    /**
     * 字符转口型（模拟）
     */
    charToViseme(char) {
        // 拼音韵母映射到口型
        const vowelMap = {
            'a': 'A', 'o': 'O', 'e': 'E',
            'i': 'I', 'u': 'U', 'v': 'U',
            'A': 'A', 'O': 'O', 'E': 'E',
            'I': 'I', 'U': 'U'
        };

        // 匹配韵母
        const vowels = 'aeiouAEIOU';
        const consonants = 'bpmfdtnlgkhjqxzcsr';

        // 检查是否是元音
        if (vowels.includes(char)) {
            return vowelMap[char] || 'A';
        }

        // 中文韵母检测（简化）
        if (/[\u4e00-\u9fa5]/.test(char)) {
            // 常见韵母模式
            const commonVowels = ['a', 'o', 'e', 'i', 'u', 'ai', 'ei', 'ui', 'ao', 'ou', 'iu', 'ie', 've', 'er', 'an', 'en', 'in', 'un', 'ang', 'eng', 'ing', 'ong'];

            // 随机选择一个口型进行模拟
            const randomVisemes = ['A', 'E', 'I', 'O', 'U'];
            return randomVisemes[Math.floor(Math.random() * randomVisemes.length)];
        }

        // 默认闭口
        return 'closed';
    }

    /**
     * 口型插值
     */
    interpolateViseme(target, speed) {
        const targetIndex = this.visemes.indexOf(target);

        if (targetIndex > this.currentVisemeIndex) {
            this.currentVisemeIndex += speed;
        } else if (targetIndex < this.currentVisemeIndex) {
            this.currentVisemeIndex -= speed;
        }

        this.currentVisemeIndex = Math.max(0, Math.min(this.visemes.length - 1, this.currentVisemeIndex));

        // 四舍五入到最近的口型
        const roundedIndex = Math.round(this.currentVisemeIndex);
        return this.visemes[roundedIndex] || 'closed';
    }

    /**
     * 获取当前口型
     */
    getCurrentViseme() {
        return this.currentViseme;
    }

    /**
     * 获取口型索引（用于渲染）
     */
    getVisemeIndex() {
        return this.visemes.indexOf(this.currentViseme);
    }

    /**
     * 清理资源
     */
    dispose() {
        if (this.audioContext) {
            this.audioContext.close();
        }
        this.isActive = false;
    }
}
