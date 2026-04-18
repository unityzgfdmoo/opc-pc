/**
 * TTS - 语音合成控制模块
 * 使用 Web Speech API 实现文本转语音
 */

export class TTS {
    constructor() {
        this.synth = window.speechSynthesis;
        this.voices = [];
        this.currentUtterance = null;
        this.isSpeaking = false;
        this.isPaused = false;
        this.voiceLoadFailed = false;

        // 设置参数
        this.rate = 1.0;      // 语速
        this.pitch = 1.0;     // 音调
        this.volume = 1.0;    // 音量

        // 回调函数
        this.onStart = null;
        this.onEnd = null;
        this.onPause = null;
        this.onResume = null;
        this.onBoundary = null;
        this.onError = null;

        // 初始化语音列表
        this.initVoices();
    }

    /**
     * 初始化语音列表
     */
    initVoices() {
        try {
            this.voices = this.synth.getVoices();
            console.log('TTS: Loaded', this.voices.length, 'voices');
        } catch (e) {
            console.warn('TTS: Could not load voices', e);
        }
    }

    /**
     * 等待语音加载
     */
    async waitForVoices(timeout = 3000) {
        return new Promise((resolve) => {
            // 如果已经有语音，直接返回
            if (this.voices.length > 0) {
                resolve(this.voices);
                return;
            }

            const timeoutId = setTimeout(() => {
                resolve(this.voices);
            }, timeout);

            // 监听语音加载完成
            if (speechSynthesis.onvoiceschanged !== undefined) {
                speechSynthesis.onvoiceschanged = () => {
                    this.initVoices();
                    if (this.voices.length > 0) {
                        clearTimeout(timeoutId);
                        resolve(this.voices);
                    }
                };
            }

            // 立即尝试获取语音
            this.initVoices();
            if (this.voices.length > 0) {
                clearTimeout(timeoutId);
                resolve(this.voices);
            }
        });
    }

    /**
     * 获取可用的语音列表
     */
    getAvailableVoices() {
        return this.voices;
    }

    /**
     * 设置语速
     */
    setRate(rate) {
        this.rate = Math.max(0.5, Math.min(2.0, rate));
    }

    /**
     * 设置音调
     */
    setPitch(pitch) {
        this.pitch = Math.max(0.5, Math.min(2.0, pitch));
    }

    /**
     * 设置音量
     */
    setVolume(volume) {
        this.volume = Math.max(0, Math.min(1, volume));
    }

    /**
     * 获取最佳中文语音
     */
    getBestChineseVoice() {
        // 优先选择中文语音
        const chineseVoices = this.voices.filter(v =>
            v.lang.includes('zh') || v.lang.includes('CN')
        );

        if (chineseVoices.length > 0) {
            // 优先选择 Microsoft 或 Google 的中文语音
            const preferred = chineseVoices.find(v =>
                v.name.includes('Microsoft') || v.name.includes('Google')
            );
            return preferred || chineseVoices[0];
        }

        // 如果没有中文语音，返回第一个可用的
        return this.voices[0];
    }

    /**
     * 文本转语音
     */
    async speak(text, options = {}) {
        // 等待语音加载
        await this.waitForVoices();

        // 停止当前语音
        this.cancel();

        // 创建 utterance
        const utterance = new SpeechSynthesisUtterance(text);

        // 设置语音
        if (options.voice) {
            utterance.voice = options.voice;
        } else {
            const voice = this.getBestChineseVoice();
            utterance.voice = voice;
            if (voice) {
                console.log('TTS: Using voice:', voice.name);
            }
        }

        // 设置参数
        utterance.rate = options.rate || this.rate;
        utterance.pitch = options.pitch || this.pitch;
        utterance.volume = options.volume || this.volume;

        // 如果没有语音，设置中文语言
        if (!utterance.voice) {
            utterance.lang = 'zh-CN';
        }

        // 事件处理
        utterance.onstart = (event) => {
            this.isSpeaking = true;
            this.isPaused = false;
            console.log('TTS: Started speaking');
            if (this.onStart) {
                this.onStart(event);
            }
        };

        utterance.onend = (event) => {
            this.isSpeaking = false;
            this.isPaused = false;
            this.currentUtterance = null;
            console.log('TTS: Finished speaking');
            if (this.onEnd) {
                this.onEnd(event);
            }
        };

        utterance.onerror = (event) => {
            this.isSpeaking = false;
            this.isPaused = false;
            this.currentUtterance = null;
            console.error('TTS Error:', event.error);
            if (this.onError) {
                this.onError(event);
            }
        };

        utterance.onpause = (event) => {
            this.isPaused = true;
            if (this.onPause) {
                this.onPause(event);
            }
        };

        utterance.onresume = (event) => {
            this.isPaused = false;
            if (this.onResume) {
                this.onResume(event);
            }
        };

        utterance.onboundary = (event) => {
            if (this.onBoundary) {
                this.onBoundary(event);
            }
        };

        this.currentUtterance = utterance;

        try {
            this.synth.speak(utterance);
        } catch (e) {
            console.error('TTS: Speak failed:', e);
        }

        return utterance;
    }

    /**
     * 停止语音
     */
    cancel() {
        this.synth.cancel();
        this.isSpeaking = false;
        this.isPaused = false;
        this.currentUtterance = null;
    }

    /**
     * 暂停语音
     */
    pause() {
        if (this.isSpeaking && !this.isPaused) {
            this.synth.pause();
        }
    }

    /**
     * 恢复语音
     */
    resume() {
        if (this.isPaused) {
            this.synth.resume();
        }
    }

    /**
     * 检查是否正在说话
     */
    checkSpeaking() {
        this.isSpeaking = this.synth.speaking;
        return this.isSpeaking;
    }

    /**
     * 估算语音时长（用于唇形同步）
     */
    estimateDuration(text) {
        // 粗略估算：每个汉字约300-500ms
        const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
        const englishWords = (text.match(/[a-zA-Z]/g) || []).length;

        const duration = (chineseChars * 0.4 + englishWords * 0.3) / this.rate;
        return Math.max(1, duration); // 至少1秒
    }
}
