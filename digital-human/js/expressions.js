/**
 * Expressions - 表情系统
 * 管理数字人的各种表情状态和过渡
 */

export class Expressions {
    constructor() {
        // 可用的表情列表
        this.availableExpressions = [
            'neutral',   // 自然
            'happy',     // 开心
            'sad',       // 悲伤
            'surprised', // 惊讶
            'angry',     // 生气
            'thinking'   // 思考
        ];

        // 当前表情
        this.currentExpression = 'neutral';
        this.targetExpression = 'neutral';
        this.intensity = 0.8;

        // 过渡相关
        this.blendFactor = 0;
        this.blendSpeed = 0.05;
        this.isTransitioning = false;

        // 表情参数
        this.expressionParams = {
            neutral: {
                eyeHeight: 1.0,
                eyeWidth: 1.0,
                browAngle: 0,
                browHeight: 0,
                mouthCorner: 0,
                mouthOpen: 0.1
            },
            happy: {
                eyeHeight: 0.7,
                eyeWidth: 1.1,
                browAngle: -5,
                browHeight: -3,
                mouthCorner: 15,
                mouthOpen: 0.3
            },
            sad: {
                eyeHeight: 0.9,
                eyeWidth: 0.95,
                browAngle: 10,
                browHeight: 5,
                mouthCorner: -15,
                mouthOpen: 0.2
            },
            surprised: {
                eyeHeight: 1.3,
                eyeWidth: 1.2,
                browAngle: -10,
                browHeight: -8,
                mouthCorner: 0,
                mouthOpen: 0.6
            },
            angry: {
                eyeHeight: 0.8,
                eyeWidth: 0.95,
                browAngle: 15,
                browHeight: -3,
                mouthCorner: -10,
                mouthOpen: 0.1
            },
            thinking: {
                eyeHeight: 0.95,
                eyeWidth: 1.0,
                browAngle: 5,
                browHeight: 2,
                mouthCorner: -5,
                mouthOpen: 0.15
            }
        };

        // 当前插值参数
        this.currentParams = { ...this.expressionParams.neutral };

        // 回调函数
        this.onExpressionChange = null;
    }

    /**
     * 设置表情
     */
    setExpression(expression, intensity = 1) {
        if (!this.availableExpressions.includes(expression)) {
            console.warn(`Expression "${expression}" not available`);
            return;
        }

        this.targetExpression = expression;
        this.intensity = intensity;
        this.isTransitioning = true;

        if (this.onExpressionChange) {
            this.onExpressionChange(expression, intensity);
        }
    }

    /**
     * 获取表情参数
     */
    getExpressionParams() {
        return { ...this.currentParams };
    }

    /**
     * 获取当前表情名称
     */
    getCurrentExpression() {
        return this.currentExpression;
    }

    /**
     * 更新表情（每帧调用）
     */
    update(deltaTime) {
        if (!this.isTransitioning) return;

        const targetParams = this.expressionParams[this.targetExpression];

        // 逐参数插值
        for (const key in targetParams) {
            const target = targetParams[key] * this.intensity;
            const current = this.currentParams[key];
            const diff = target - current;

            if (Math.abs(diff) > 0.01) {
                this.currentParams[key] += diff * this.blendSpeed;
            } else {
                this.currentParams[key] = target;
            }
        }

        // 检查过渡完成
        let allClose = true;
        for (const key in targetParams) {
            const target = targetParams[key] * this.intensity;
            if (Math.abs(this.currentParams[key] - target) > 0.01) {
                allClose = false;
                break;
            }
        }

        if (allClose) {
            this.isTransitioning = false;
            this.currentExpression = this.targetExpression;
        }
    }

    /**
     * 获取表情ID
     */
    getExpressionIndex() {
        return this.availableExpressions.indexOf(this.currentExpression);
    }

    /**
     * 重置为自然表情
     */
    reset() {
        this.targetExpression = 'neutral';
        this.intensity = 0.8;
        this.isTransitioning = true;
    }
}
