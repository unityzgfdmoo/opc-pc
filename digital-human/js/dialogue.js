/**
 * Dialogue - 对话系统
 * 管理预设对话和自定义对话
 */

export class Dialogue {
    constructor() {
        // 预设问答库
        this.presetDialogues = [
            {
                trigger: '你好',
                responses: [
                    '你好！很高兴认识你！',
                    '嗨，你好呀！有什么我可以帮助你的吗？',
                    '你好！欢迎来到数字人演示系统。'
                ]
            },
            {
                trigger: '自我介绍',
                responses: [
                    '我叫小智，是一名数字人助手。我可以帮助你回答各种问题。',
                    '我是由先进技术驱动的虚拟形象，可以和你进行自然的对话交流。'
                ]
            },
            {
                trigger: '功能',
                responses: [
                    '我可以帮助你回答问题、提供信息、还可以做自我介绍哦！',
                    '我的能力包括：智能对话、表情变化、唇形同步、手势动作等。'
                ]
            },
            {
                trigger: '天气',
                responses: [
                    '今天天气真不错！阳光明媚，心情也很棒！',
                    '让我看看...今天天气晴朗，适合外出活动。'
                ]
            },
            {
                trigger: '谢谢',
                responses: [
                    '不客气！很高兴能帮到你！',
                    '谢谢你的认可！有需要随时找我哦。'
                ]
            }
        ];

        // 当前对话状态
        this.isActive = false;
        this.currentText = '';
        this.displayedText = '';
        this.charIndex = 0;

        // 打字机效果
        this.charDelay = 50; // 每字符延迟（毫秒）
        this.lastCharTime = 0;

        // 回调函数
        this.onStart = null;
        this.onCharTyped = null;
        this.onComplete = null;
        this.onRequestTTS = null;
    }

    /**
     * 处理用户输入
     */
    processInput(text) {
        // 查找匹配的预设
        for (const dialogue of this.presetDialogues) {
            if (text.includes(dialogue.trigger)) {
                const responses = dialogue.responses;
                const response = responses[Math.floor(Math.random() * responses.length)];
                return response;
            }
        }

        // 默认回复
        return this.getDefaultResponse(text);
    }

    /**
     * 获取默认回复
     */
    getDefaultResponse(input) {
        if (!input || input.trim().length === 0) {
            return '有什么想和我聊的吗？';
        }

        // 基于输入内容生成相关回复
        if (input.includes('？') || input.includes('?')) {
            return '这是个有趣的问题！让我想想...对不起，我还在学习中，暂时无法回答这个问题。';
        }

        if (input.length > 20) {
            return '我听到了！你在说 "' + input.substring(0, 15) + '..." 的话题。让我继续听你说。';
        }

        return '我明白了！"' + input + '" 是个不错的话题。还有什么想聊的吗？';
    }

    /**
     * 开始对话
     */
    start(text) {
        this.currentText = text;
        this.displayedText = '';
        this.charIndex = 0;
        this.isActive = true;
        this.lastCharTime = 0;

        if (this.onStart) {
            this.onStart(text);
        }
    }

    /**
     * 更新对话（每帧调用）
     */
    update(timestamp) {
        if (!this.isActive) return this.displayedText;

        // 打字机效果
        if (this.charIndex < this.currentText.length) {
            if (timestamp - this.lastCharTime >= this.charDelay) {
                this.charIndex++;
                this.displayedText = this.currentText.substring(0, this.charIndex);
                this.lastCharTime = timestamp;

                if (this.onCharTyped) {
                    this.onCharTyped(this.displayedText);
                }
            }
        } else {
            // 对话完成
            this.isActive = false;
            if (this.onComplete) {
                this.onComplete();
            }
        }

        return this.displayedText;
    }

    /**
     * 停止对话
     */
    stop() {
        this.isActive = false;
        this.currentText = '';
        this.displayedText = '';
        this.charIndex = 0;
    }

    /**
     * 立即显示完整文本
     */
    showInstant(text) {
        this.displayedText = text;
        this.currentText = text;
        this.charIndex = text.length;
        this.isActive = false;
    }

    /**
     * 获取当前显示的文本
     */
    getDisplayedText() {
        return this.displayedText;
    }

    /**
     * 是否正在显示
     */
    isDisplaying() {
        return this.isActive && this.charIndex < this.currentText.length;
    }

    /**
     * 设置打字延迟
     */
    setCharDelay(delay) {
        this.charDelay = Math.max(10, Math.min(200, delay));
    }

    /**
     * 添加自定义预设
     */
    addPreset(trigger, responses) {
        this.presetDialogues.push({
            trigger,
            responses: Array.isArray(responses) ? responses : [responses]
        });
    }

    /**
     * 获取所有预设触发词
     */
    getTriggers() {
        return this.presetDialogues.map(d => d.trigger);
    }
}
