/**
 * Renderer - Canvas渲染引擎
 * 负责数字人的整体渲染和动画循环
 */

export class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;

        this.isRunning = false;
        this.lastTime = 0;
        this.frameCount = 0;
        this.fps = 60;
        this.fpsUpdateInterval = 500;
        this.lastFpsUpdate = 0;

        this.animationId = null;

        // 渲染层次
        this.layers = {
            background: null,
            body: null,
            face: null,
            effects: null
        };

        // 全局状态
        this.state = {
            currentExpression: 'neutral',
            expressionIntensity: 0.8,
            currentAction: 'idle1',
            isSpeaking: false,
            lipShape: 'closed',
            time: 0
        };

        // 回调函数
        this.onFrame = null;
        this.onFpsUpdate = null;
    }

    /**
     * 开始渲染循环
     */
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.lastTime = performance.now();
        this.lastFpsUpdate = this.lastTime;
        this.loop();
    }

    /**
     * 停止渲染循环
     */
    stop() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    /**
     * 渲染主循环
     */
    loop() {
        if (!this.isRunning) return;

        const currentTime = performance.now();
        const deltaTime = (currentTime - this.lastTime) / 1000;
        this.lastTime = currentTime;

        // 更新FPS
        this.frameCount++;
        if (currentTime - this.lastFpsUpdate >= this.fpsUpdateInterval) {
            this.fps = Math.round((this.frameCount * 1000) / (currentTime - this.lastFpsUpdate));
            this.frameCount = 0;
            this.lastFpsUpdate = currentTime;
            if (this.onFpsUpdate) {
                this.onFpsUpdate(this.fps);
            }
        }

        // 更新时间
        this.state.time += deltaTime;

        // 清空画布
        this.clear();

        // 渲染背景
        this.renderBackground();

        // 渲染身体
        this.renderBody();

        // 渲染面部
        this.renderFace();

        // 渲染特效
        this.renderEffects();

        // 调用帧回调
        if (this.onFrame) {
            this.onFrame(deltaTime);
        }

        this.animationId = requestAnimationFrame(() => this.loop());
    }

    /**
     * 清空画布
     */
    clear() {
        this.ctx.clearRect(0, 0, this.width, this.height);
    }

    /**
     * 渲染背景
     */
    renderBackground() {
        const ctx = this.ctx;

        // 渐变背景
        const gradient = ctx.createRadialGradient(
            this.width / 2, this.height / 2, 0,
            this.width / 2, this.height / 2, this.width * 0.7
        );
        gradient.addColorStop(0, '#1e293b');
        gradient.addColorStop(0.5, '#0f172a');
        gradient.addColorStop(1, '#0a0f1a');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, this.width, this.height);

        // 光晕效果
        const glowGradient = ctx.createRadialGradient(
            this.width / 2, this.height * 0.4, 0,
            this.width / 2, this.height * 0.4, 150
        );
        glowGradient.addColorStop(0, 'rgba(99, 102, 241, 0.2)');
        glowGradient.addColorStop(0.5, 'rgba(139, 92, 246, 0.1)');
        glowGradient.addColorStop(1, 'transparent');

        ctx.fillStyle = glowGradient;
        ctx.fillRect(0, 0, this.width, this.height);
    }

    /**
     * 渲染身体
     */
    renderBody() {
        const ctx = this.ctx;
        const centerX = this.width / 2;
        const baseY = this.height * 0.95;

        // 呼吸动画
        const breathOffset = Math.sin(this.state.time * 1.5) * 3;

        // 肩部和上半身
        ctx.save();
        ctx.translate(0, breathOffset);

        // 身体渐变
        const bodyGradient = ctx.createLinearGradient(
            centerX - 100, baseY - 200,
            centerX + 100, baseY
        );
        bodyGradient.addColorStop(0, '#3b4054');
        bodyGradient.addColorStop(0.5, '#2d3142');
        bodyGradient.addColorStop(1, '#1f2229');

        // 绘制身体轮廓
        ctx.beginPath();
        ctx.moveTo(centerX - 120, baseY);
        ctx.quadraticCurveTo(centerX - 140, baseY - 100, centerX - 100, baseY - 180);
        ctx.lineTo(centerX - 80, baseY - 220);
        ctx.quadraticCurveTo(centerX, baseY - 240, centerX + 80, baseY - 220);
        ctx.lineTo(centerX + 100, baseY - 180);
        ctx.quadraticCurveTo(centerX + 140, baseY - 100, centerX + 120, baseY);
        ctx.closePath();

        ctx.fillStyle = bodyGradient;
        ctx.fill();

        // 衣服领口
        ctx.beginPath();
        ctx.moveTo(centerX - 40, baseY - 200);
        ctx.quadraticCurveTo(centerX, baseY - 180, centerX + 40, baseY - 200);
        ctx.quadraticCurveTo(centerX, baseY - 160, centerX - 40, baseY - 200);
        ctx.fillStyle = '#4a4e5a';
        ctx.fill();

        // 衬衫领子
        ctx.beginPath();
        ctx.moveTo(centerX - 50, baseY - 200);
        ctx.lineTo(centerX - 30, baseY - 160);
        ctx.lineTo(centerX, baseY - 180);
        ctx.lineTo(centerX + 30, baseY - 160);
        ctx.lineTo(centerX + 50, baseY - 200);
        ctx.strokeStyle = '#5a5f6a';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.restore();
    }

    /**
     * 渲染面部
     */
    renderFace() {
        const ctx = this.ctx;
        const centerX = this.width / 2;
        const faceY = this.height * 0.25;
        const faceWidth = 160;
        const faceHeight = 200;

        // 保存上下文状态
        ctx.save();

        // 呼吸带动的面部微动
        const breathOffset = Math.sin(this.state.time * 1.5) * 1.5;
        ctx.translate(0, breathOffset);

        // 面部阴影
        ctx.beginPath();
        ctx.ellipse(centerX, faceY + faceHeight/2 + 10, faceWidth/2 + 5, faceHeight/2 + 5, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fill();

        // 面部主体
        const faceGradient = ctx.createRadialGradient(
            centerX, faceY, 0,
            centerX, faceY, faceWidth
        );
        faceGradient.addColorStop(0, '#e8c4a0');
        faceGradient.addColorStop(0.7, '#d4a574');
        faceGradient.addColorStop(1, '#c49464');

        ctx.beginPath();
        ctx.ellipse(centerX, faceY, faceWidth/2, faceHeight/2, 0, 0, Math.PI * 2);
        ctx.fillStyle = faceGradient;
        ctx.fill();

        // 脖子
        ctx.beginPath();
        ctx.moveTo(centerX - 35, faceY + faceHeight/2 - 10);
        ctx.quadraticCurveTo(centerX - 40, faceY + faceHeight/2 + 60, centerX - 50, faceY + faceHeight/2 + 100);
        ctx.lineTo(centerX + 50, faceY + faceHeight/2 + 100);
        ctx.quadraticCurveTo(centerX + 40, faceY + faceHeight/2 + 60, centerX + 35, faceY + faceHeight/2 - 10);
        ctx.fillStyle = '#d4a574';
        ctx.fill();

        // 渲染眼睛
        this.renderEyes(ctx, centerX, faceY - 30);

        // 渲染眉毛
        this.renderEyebrows(ctx, centerX, faceY - 50);

        // 渲染鼻子
        this.renderNose(ctx, centerX, faceY + 10);

        // 渲染嘴巴（包含唇形同步）
        this.renderMouth(ctx, centerX, faceY + 70);

        // 渲染耳朵
        this.renderEars(ctx, centerX, faceY);

        ctx.restore();
    }

    /**
     * 渲染眼睛
     */
    renderEyes(ctx, centerX, y) {
        const eyeSpacing = 45;
        const eyeWidth = 28;
        const eyeHeight = 16;

        // 眨眼动画
        let blinkProgress = 0;
        const blinkCycle = 4; // 秒
        const blinkDuration = 0.15;
        const timeInCycle = this.state.time % blinkCycle;

        if (timeInCycle < blinkDuration) {
            blinkProgress = timeInCycle / blinkDuration;
        } else if (timeInCycle < blinkDuration * 2) {
            blinkProgress = 1 - (timeInCycle - blinkDuration) / blinkDuration;
        }

        // 表情影响眼睛形状
        let eyeHeightMod = 1;
        let eyeWidthMod = 1;
        switch (this.state.currentExpression) {
            case 'happy':
                eyeHeightMod = 0.7;
                break;
            case 'surprised':
                eyeHeightMod = 1.3;
                eyeWidthMod = 1.1;
                break;
            case 'angry':
                eyeHeightMod = 0.8;
                break;
        }
        eyeHeightMod *= (1 - blinkProgress * 0.9);
        eyeHeight *= eyeHeightMod;

        [-1, 1].forEach(side => {
            const eyeX = centerX + side * eyeSpacing;

            // 眼眶
            ctx.beginPath();
            ctx.ellipse(eyeX, y, eyeWidth * eyeWidthMod, eyeHeight, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#8b7355';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // 虹膜
            const irisRadius = eyeHeight * 0.7;
            const irisGradient = ctx.createRadialGradient(eyeX, y, 0, eyeX, y, irisRadius);
            irisGradient.addColorStop(0, '#4a3728');
            irisGradient.addColorStop(0.6, '#2d1f14');
            irisGradient.addColorStop(1, '#1a1108');

            ctx.beginPath();
            ctx.ellipse(eyeX, y, irisRadius, irisRadius * eyeHeightMod, 0, 0, Math.PI * 2);
            ctx.fillStyle = irisGradient;
            ctx.fill();

            // 瞳孔
            const pupilRadius = irisRadius * 0.4;
            ctx.beginPath();
            ctx.ellipse(eyeX, y, pupilRadius, pupilRadius * eyeHeightMod, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#000000';
            ctx.fill();

            // 高光
            const highlightRadius = irisRadius * 0.2;
            ctx.beginPath();
            ctx.ellipse(eyeX - pupilRadius * 0.3, y - pupilRadius * 0.3, highlightRadius, highlightRadius * eyeHeightMod, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.fill();
        });
    }

    /**
     * 渲染眉毛
     */
    renderEyebrows(ctx, centerX, y) {
        const browSpacing = 40;
        const browWidth = 35;
        const browThickness = 4;

        // 表情影响眉毛
        let browAngle = 0;
        let browOffset = 0;

        switch (this.state.currentExpression) {
            case 'happy':
                browAngle = -5;
                browOffset = -5;
                break;
            case 'sad':
                browAngle = 10;
                browOffset = 5;
                break;
            case 'angry':
                browAngle = 15;
                browOffset = -3;
                break;
            case 'surprised':
                browAngle = -10;
                browOffset = -8;
                break;
            case 'thinking':
                browAngle = 5;
                browOffset = 0;
                break;
        }

        browAngle *= this.state.expressionIntensity;
        browOffset *= this.state.expressionIntensity;

        [-1, 1].forEach(side => {
            const browX = centerX + side * browSpacing;

            ctx.save();
            ctx.translate(browX, y + browOffset);
            ctx.rotate(browAngle * Math.PI / 180);

            // 眉毛形状
            ctx.beginPath();
            ctx.moveTo(-browWidth/2, browThickness/2);
            ctx.quadraticCurveTo(0, -browThickness/2, browWidth/2, browThickness/2);
            ctx.quadraticCurveTo(0, browThickness, -browWidth/2, browThickness/2);

            const browGradient = ctx.createLinearGradient(-browWidth/2, 0, browWidth/2, 0);
            browGradient.addColorStop(0, '#5a4a3a');
            browGradient.addColorStop(0.5, '#4a3a2a');
            browGradient.addColorStop(1, '#3a2a1a');
            ctx.fillStyle = browGradient;
            ctx.fill();

            ctx.restore();
        });
    }

    /**
     * 渲染鼻子
     */
    renderNose(ctx, centerX, y) {
        // 鼻梁
        ctx.beginPath();
        ctx.moveTo(centerX, y - 25);
        ctx.quadraticCurveTo(centerX + 8, y - 10, centerX + 5, y + 5);
        ctx.strokeStyle = '#b8956e';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 鼻翼
        ctx.beginPath();
        ctx.moveTo(centerX + 5, y + 5);
        ctx.quadraticCurveTo(centerX + 15, y + 10, centerX + 12, y + 15);
        ctx.quadraticCurveTo(centerX + 8, y + 12, centerX + 5, y + 5);
        ctx.fillStyle = '#c9a07a';
        ctx.fill();

        // 鼻尖高光
        ctx.beginPath();
        ctx.ellipse(centerX + 3, y + 8, 4, 3, -0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fill();
    }

    /**
     * 渲染嘴巴（包含唇形同步）
     */
    renderMouth(ctx, centerX, y) {
        const mouthWidth = 50;
        const lipColor = '#c4756e';

        // 唇形同步参数
        let upperLipHeight = 6;
        let lowerLipHeight = 6;
        let mouthOpenness = 0;
        let cornerAngle = 0;

        // 根据当前唇形状态调整
        switch (this.state.lipShape) {
            case 'A':
                mouthOpenness = 0.6;
                upperLipHeight = 4;
                lowerLipHeight = 10;
                break;
            case 'E':
                mouthOpenness = 0.4;
                upperLipHeight = 5;
                lowerLipHeight = 7;
                break;
            case 'I':
                mouthOpenness = 0.2;
                upperLipHeight = 6;
                lowerLipHeight = 6;
                cornerAngle = -10;
                break;
            case 'O':
                mouthOpenness = 0.8;
                upperLipHeight = 3;
                lowerLipHeight = 11;
                break;
            case 'U':
                mouthOpenness = 0.3;
                upperLipHeight = 7;
                lowerLipHeight = 5;
                cornerAngle = 10;
                break;
            case 'closed':
            default:
                mouthOpenness = 0;
                upperLipHeight = 6;
                lowerLipHeight = 6;
        }

        // 表情影响嘴角
        switch (this.state.currentExpression) {
            case 'happy':
                cornerAngle = 15 * this.state.expressionIntensity;
                break;
            case 'sad':
                cornerAngle = -15 * this.state.expressionIntensity;
                mouthOpenness *= 0.5;
                break;
            case 'surprised':
                mouthOpenness = Math.max(mouthOpenness, 0.4);
                break;
            case 'angry':
                cornerAngle = -10 * this.state.expressionIntensity;
                break;
        }

        // 如果在说话，增加随机微动
        if (this.state.isSpeaking && mouthOpenness > 0) {
            const wobble = Math.sin(this.state.time * 20) * 0.5;
            mouthOpenness += wobble * 0.1;
        }

        ctx.save();
        ctx.translate(centerX, y);

        // 嘴巴轮廓
        ctx.beginPath();

        // 上唇
        ctx.moveTo(-mouthWidth/2, 0);
        ctx.quadraticCurveTo(
            -mouthWidth/4, -upperLipHeight * (1 + cornerAngle * 0.02),
            0, -upperLipHeight * (1 - mouthOpenness * 0.3)
        );
        ctx.quadraticCurveTo(
            mouthWidth/4, -upperLipHeight * (1 + cornerAngle * 0.02),
            mouthWidth/2, 0
        );

        // 右嘴角
        ctx.quadraticCurveTo(
            mouthWidth/2 + cornerAngle, cornerAngle * 0.3,
            mouthWidth/2 - 5, upperLipHeight + mouthOpenness * 5
        );

        // 下唇
        ctx.quadraticCurveTo(
            mouthWidth/4, lowerLipHeight + mouthOpenness * 8,
            0, lowerLipHeight + mouthOpenness * 5
        );
        ctx.quadraticCurveTo(
            -mouthWidth/4, lowerLipHeight + mouthOpenness * 8,
            -mouthWidth/2 - 5, upperLipHeight + mouthOpenness * 5
        );

        // 左嘴角
        ctx.quadraticCurveTo(
            -mouthWidth/2 + cornerAngle, cornerAngle * 0.3,
            -mouthWidth/2, 0
        );

        ctx.closePath();

        // 嘴唇渐变
        const lipGradient = ctx.createLinearGradient(0, -upperLipHeight, 0, lowerLipHeight);
        lipGradient.addColorStop(0, lipColor);
        lipGradient.addColorStop(0.5, '#d4857a');
        lipGradient.addColorStop(1, lipColor);
        ctx.fillStyle = lipGradient;
        ctx.fill();

        // 嘴唇高光
        ctx.beginPath();
        ctx.ellipse(0, -upperLipHeight + 2, mouthWidth/4, 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fill();

        ctx.restore();
    }

    /**
     * 渲染耳朵
     */
    renderEars(ctx, centerX, faceY) {
        const earOffsetX = 82;
        const earY = faceY - 10;
        const earHeight = 35;
        const earWidth = 12;

        [-1, 1].forEach(side => {
            const earX = centerX + side * earOffsetX;

            ctx.beginPath();
            ctx.ellipse(earX, earY, earWidth, earHeight/2, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#d4a574';
            ctx.fill();

            // 耳垂
            ctx.beginPath();
            ctx.ellipse(earX + side * 5, earY + earHeight/2 - 5, earWidth * 0.7, 8, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#c49a6c';
            ctx.fill();

            // 耳环孔
            ctx.beginPath();
            ctx.arc(earX, earY + earHeight/2 - 12, 2, 0, Math.PI * 2);
            ctx.fillStyle = '#8b7355';
            ctx.fill();
        });
    }

    /**
     * 渲染特效
     */
    renderEffects() {
        const ctx = this.ctx;

        // 说话时的声波动效
        if (this.state.isSpeaking) {
            this.renderSoundWaves(ctx);
        }
    }

    /**
     * 渲染声波
     */
    renderSoundWaves(ctx) {
        const centerX = this.width / 2;
        const y = this.height * 0.75;

        for (let i = 0; i < 3; i++) {
            const radius = 30 + i * 15 + Math.sin(this.state.time * 10 + i) * 5;
            const alpha = 0.3 - i * 0.1;

            ctx.beginPath();
            ctx.arc(centerX, y, radius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(99, 102, 241, ${alpha})`;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
    }

    /**
     * 设置表情
     */
    setExpression(expression, intensity = 1) {
        this.state.currentExpression = expression;
        this.state.expressionIntensity = intensity;
    }

    /**
     * 设置动作
     */
    setAction(action) {
        this.state.currentAction = action;
    }

    /**
     * 设置唇形
     */
    setLipShape(shape) {
        this.state.lipShape = shape;
    }

    /**
     * 设置说话状态
     */
    setSpeaking(isSpeaking) {
        this.state.isSpeaking = isSpeaking;
    }

    /**
     * 获取当前状态
     */
    getState() {
        return { ...this.state };
    }
}
