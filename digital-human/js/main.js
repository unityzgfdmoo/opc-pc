/**
 * Digital Human - Main Entry Point
 * 数字人演示系统主入口
 */

import { Renderer } from './renderer.js';
import { TTS } from './tts.js';
import { LipSync } from './lipSync.js';
import { Expressions } from './expressions.js';
import { Gestures } from './gestures.js';
import { Dialogue } from './dialogue.js';

class DigitalHumanApp {
    constructor() {
        // 核心组件
        this.renderer = null;
        this.tts = null;
        this.lipSync = null;
        this.expressions = null;
        this.gestures = null;
        this.dialogue = null;

        // UI 元素
        this.elements = {};

        // 状态
        this.state = {
            isInitialized: false,
            isSpeaking: false,
            currentExpression: 'neutral',
            currentAction: 'idle1',
            lipSyncEnabled: true
        };

        // 初始化
        this.init();
    }

    /**
     * 初始化应用
     */
    async init() {
        try {
            // 检查 Web Speech API 支持
            if (!window.speechSynthesis) {
                console.warn('Web Speech API not supported');
                alert('您的浏览器不支持 Web Speech API 语音合成。\n\n推荐使用 Chrome、Edge 或 Safari 浏览器。');
            } else {
                console.log('Web Speech API supported');
            }

            // 等待 DOM 加载完成
            if (document.readyState !== 'complete') {
                await new Promise(resolve => window.addEventListener('load', resolve));
            }

            // 获取 UI 元素
            this.cacheElements();

            // 初始化组件
            this.initComponents();

            // 初始化渲染器
            this.initRenderer();

            // 绑定事件
            this.bindEvents();

            // 创建粒子背景
            this.createParticles();

            // 启动渲染循环
            this.renderer.start();

            // 开始待机动作
            this.gestures.play('idle1', true);

            this.state.isInitialized = true;
            console.log('Digital Human App initialized successfully');

        } catch (error) {
            console.error('Failed to initialize app:', error);
        }
    }

    /**
     * 缓存 DOM 元素
     */
    cacheElements() {
        this.elements = {
            canvas: document.getElementById('digitalHumanCanvas'),
            statusIndicator: document.getElementById('statusIndicator'),
            statusText: document.querySelector('.status-text'),

            // 表情控制
            expressionGrid: document.getElementById('expressionGrid'),
            intensitySlider: document.getElementById('intensitySlider'),
            intensityValue: document.getElementById('intensityValue'),

            // 动作控制
            actionGrid: document.getElementById('actionGrid'),

            // 语音设置
            speechRate: document.getElementById('speechRate'),
            speechPitch: document.getElementById('speechPitch'),
            speechRateValue: document.getElementById('speechRateValue'),
            speechPitchValue: document.getElementById('speechPitchValue'),

            // 对话控制
            presetButtons: document.getElementById('presetButtons'),
            customText: document.getElementById('customText'),
            speakBtn: document.getElementById('speakBtn'),
            stopBtn: document.getElementById('stopBtn'),

            // 状态栏
            currentState: document.getElementById('currentState'),
            fpsDisplay: document.getElementById('fpsDisplay'),
            lipSyncStatus: document.getElementById('lipSyncStatus'),
            currentExpressionDisplay: document.getElementById('currentExpression'),
            currentActionDisplay: document.getElementById('currentAction')
        };
    }

    /**
     * 初始化各组件
     */
    initComponents() {
        // TTS
        this.tts = new TTS();
        this.tts.onStart = () => this.onSpeechStart();
        this.tts.onEnd = () => this.onSpeechEnd();
        this.tts.onError = (e) => {
            console.error('TTS Error:', e);
            this.state.isSpeaking = false;
            this.renderer.setSpeaking(false);
            alert('语音合成失败，请检查浏览器是否支持 Web Speech API 或已安装中文语音包。\n\n推荐使用 Chrome 浏览器。');
        };

        // LipSync
        this.lipSync = new LipSync();
        this.lipSync.init();
        this.lipSync.onVisemeChange = (viseme) => {
            this.renderer.setLipShape(viseme);
        };

        // Expressions
        this.expressions = new Expressions();
        this.expressions.onExpressionChange = (expression, intensity) => {
            this.state.currentExpression = expression;
            this.renderer.setExpression(expression, intensity);
            this.updateExpressionUI(expression);
        };

        // Gestures
        this.gestures = new Gestures();
        this.gestures.onGestureComplete = (gesture) => {
            if (this.gestures.gestureCategories.gesture.includes(gesture)) {
                this.gestures.play('idle1', true);
            }
        };

        // Dialogue
        this.dialogue = new Dialogue();
        this.dialogue.onStart = (text) => {
            // 开始说话
        };
        this.dialogue.onComplete = () => {
            this.onDialogueComplete();
        };
    }

    /**
     * 初始化渲染器
     */
    initRenderer() {
        this.renderer = new Renderer(this.elements.canvas);

        // 设置 FPS 回调
        this.renderer.onFpsUpdate = (fps) => {
            this.elements.fpsDisplay.textContent = fps;
        };

        // 设置帧回调
        this.renderer.onFrame = (deltaTime) => {
            this.updateAnimation(deltaTime);
        };
    }

    /**
     * 更新动画
     */
    updateAnimation(deltaTime) {
        // 更新表情
        this.expressions.update(deltaTime);

        // 更新动作
        this.gestures.update(deltaTime);

        // 如果正在说话，更新唇形同步
        if (this.state.isSpeaking) {
            const viseme = this.lipSync.update(performance.now());
            this.renderer.setLipShape(viseme);
        }

        // 更新状态栏
        this.updateStatusBar();
    }

    /**
     * 绑定事件
     */
    bindEvents() {
        // 表情选择
        this.elements.expressionGrid.addEventListener('click', (e) => {
            const btn = e.target.closest('.expression-btn');
            if (btn) {
                const expression = btn.dataset.expression;
                const intensity = parseInt(this.elements.intensitySlider.value) / 100;
                this.setExpression(expression, intensity);
            }
        });

        // 表情强度滑块
        this.elements.intensitySlider.addEventListener('input', (e) => {
            const intensity = parseInt(e.target.value) / 100;
            this.elements.intensityValue.textContent = e.target.value + '%';
            this.expressions.intensity = intensity;
            this.renderer.state.expressionIntensity = intensity;
        });

        // 动作选择
        this.elements.actionGrid.addEventListener('click', (e) => {
            const btn = e.target.closest('.action-btn');
            if (btn) {
                const action = btn.dataset.action;
                this.setAction(action);
            }
        });

        // 语速滑块
        this.elements.speechRate.addEventListener('input', (e) => {
            const rate = parseFloat(e.target.value);
            this.tts.setRate(rate);
            this.elements.speechRateValue.textContent = rate.toFixed(1) + 'x';
        });

        // 音调滑块
        this.elements.speechPitch.addEventListener('input', (e) => {
            const pitch = parseFloat(e.target.value);
            this.tts.setPitch(pitch);
            this.elements.speechPitchValue.textContent = pitch.toFixed(1);
        });

        // 预设对话按钮
        this.elements.presetButtons.addEventListener('click', (e) => {
            const btn = e.target.closest('.preset-btn');
            if (btn) {
                const text = btn.dataset.text;
                this.speak(text);
            }
        });

        // 自定义输入播放
        this.elements.speakBtn.addEventListener('click', () => {
            const text = this.elements.customText.value.trim();
            if (text) {
                this.speak(text);
            }
        });

        // 停止按钮
        this.elements.stopBtn.addEventListener('click', () => {
            this.stop();
        });

        // 回车发送（Shift+Enter换行）
        this.elements.customText.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.elements.speakBtn.click();
            }
        });
    }

    /**
     * 设置表情
     */
    setExpression(expression, intensity = 0.8) {
        this.expressions.setExpression(expression, intensity);
        this.state.currentExpression = expression;
    }

    /**
     * 设置动作
     */
    setAction(action) {
        this.gestures.play(action, false);
        this.state.currentAction = action;
        this.updateActionUI(action);
    }

    /**
     * 说话
     */
    speak(text) {
        if (this.state.isSpeaking) {
            this.stop();
        }

        // 处理对话
        const response = this.dialogue.processInput(text);

        // 开始对话显示
        this.dialogue.start(response);

        // 设置开心表情
        this.setExpression('happy', 0.6);

        // 挥手动作
        this.setAction('wave');

        // 开始 TTS
        this.tts.speak(response, {
            rate: parseFloat(this.elements.speechRate.value),
            pitch: parseFloat(this.elements.speechPitch.value)
        });

        // 开始唇形同步
        this.lipSync.start(response);
        this.state.isSpeaking = true;
        this.renderer.setSpeaking(true);
    }

    /**
     * 停止
     */
    stop() {
        // 停止 TTS
        this.tts.cancel();

        // 停止唇形同步
        this.lipSync.stop();

        // 停止对话
        this.dialogue.stop();

        // 重置状态
        this.state.isSpeaking = false;
        this.renderer.setSpeaking(false);

        // 恢复表情和动作
        this.setExpression('neutral', 0.8);
        this.setAction('idle1');

        // 更新 UI
        this.updateStatusUI('idle');
    }

    /**
     * 语音开始回调
     */
    onSpeechStart() {
        this.state.isSpeaking = true;
        this.renderer.setSpeaking(true);
        this.updateStatusUI('speaking');
    }

    /**
     * 语音结束回调
     */
    onSpeechEnd() {
        this.lipSync.stop();
        this.state.isSpeaking = false;
        this.renderer.setSpeaking(false);
    }

    /**
     * 对话完成回调
     */
    onDialogueComplete() {
        // 延迟后恢复默认状态
        setTimeout(() => {
            if (!this.state.isSpeaking) {
                this.setExpression('neutral', 0.8);
                this.updateStatusUI('idle');
            }
        }, 1000);
    }

    /**
     * 更新表情 UI
     */
    updateExpressionUI(expression) {
        const buttons = this.elements.expressionGrid.querySelectorAll('.expression-btn');
        buttons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.expression === expression);
        });

        const expressionNames = {
            neutral: '自然',
            happy: '开心',
            sad: '悲伤',
            surprised: '惊讶',
            angry: '生气',
            thinking: '思考'
        };

        this.elements.currentExpressionDisplay.textContent = expressionNames[expression] || expression;
    }

    /**
     * 更新动作 UI
     */
    updateActionUI(action) {
        const buttons = this.elements.actionGrid.querySelectorAll('.action-btn');
        buttons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.action === action);
        });

        const actionNames = {
            idle1: '待机1',
            idle2: '待机2',
            idle3: '待机3',
            wave: '挥手',
            point: '指向',
            nod: '点头',
            shrug: '耸肩'
        };

        this.elements.currentActionDisplay.textContent = actionNames[action] || action;
    }

    /**
     * 更新状态 UI
     */
    updateStatusUI(status) {
        const statusDot = this.elements.statusIndicator.querySelector('.status-dot');
        const statusText = this.elements.statusText;

        statusDot.className = 'status-dot';

        switch (status) {
            case 'speaking':
                statusDot.classList.add('speaking');
                statusText.textContent = '说话中';
                this.elements.currentState.textContent = '说话中';
                break;
            case 'listening':
                statusDot.classList.add('listening');
                statusText.textContent = '聆听中';
                this.elements.currentState.textContent = '聆听中';
                break;
            default:
                statusText.textContent = '待机中';
                this.elements.currentState.textContent = '待机';
        }
    }

    /**
     * 更新状态栏
     */
    updateStatusBar() {
        this.elements.lipSyncStatus.textContent = this.state.isSpeaking ? '活动中' : '关闭';
    }

    /**
     * 创建粒子背景
     */
    createParticles() {
        const container = document.getElementById('particles');
        const particleCount = 30;

        for (let i = 0; i < particleCount; i++) {
            const particle = document.createElement('div');
            particle.className = 'particle';
            particle.style.left = Math.random() * 100 + '%';
            particle.style.top = Math.random() * 100 + '%';
            particle.style.animationDelay = Math.random() * 8 + 's';
            particle.style.animationDuration = (6 + Math.random() * 4) + 's';
            container.appendChild(particle);
        }
    }
}

// 启动应用
window.addEventListener('DOMContentLoaded', () => {
    new DigitalHumanApp();
});
