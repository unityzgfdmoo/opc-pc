/**
 * Gestures - 手势系统
 * 管理数字人的身体动作和手势
 */

export class Gestures {
    constructor() {
        // 可用的动作列表
        this.availableGestures = [
            'idle1',  // 待机1 - 轻微呼吸
            'idle2',  // 待机2 - 头部微动
            'idle3',  // 待机3 - 轻微摇摆
            'wave',   // 挥手
            'point',  // 指向
            'nod',    // 点头
            'shrug'   // 耸肩
        ];

        // 动作分类
        this.gestureCategories = {
            idle: ['idle1', 'idle2', 'idle3'],
            gesture: ['wave', 'point', 'nod', 'shrug']
        };

        // 当前动作
        this.currentGesture = 'idle1';
        this.isPlaying = false;
        this.isLooping = true;

        // 动作参数
        this.gestureParams = {
            idle1: {
                type: 'idle',
                duration: 4000,
                headTilt: 0,
                headTurn: 0,
                shoulderRaise: 0,
                armRaise: 0,
                handMove: 0
            },
            idle2: {
                type: 'idle',
                duration: 5000,
                headTilt: 3,
                headTurn: 5,
                shoulderRaise: 0,
                armRaise: 0,
                handMove: 0
            },
            idle3: {
                type: 'idle',
                duration: 4500,
                headTilt: 2,
                headTurn: 0,
                shoulderRaise: 2,
                armRaise: 0,
                handMove: 0
            },
            wave: {
                type: 'gesture',
                duration: 2000,
                headTilt: 0,
                headTurn: 15,
                shoulderRaise: 0,
                armRaise: 30,
                handMove: 45
            },
            point: {
                type: 'gesture',
                duration: 1500,
                headTilt: -5,
                headTurn: 20,
                shoulderRaise: 0,
                armRaise: 40,
                handMove: 0
            },
            nod: {
                type: 'gesture',
                duration: 1200,
                headTilt: 10,
                headTurn: 0,
                shoulderRaise: 0,
                armRaise: 0,
                handMove: 0,
                nodCycles: 2
            },
            shrug: {
                type: 'gesture',
                duration: 1500,
                headTilt: -3,
                headTurn: 0,
                shoulderRaise: 15,
                armRaise: 10,
                handMove: 5
            }
        };

        // 当前插值参数
        this.currentParams = { ...this.gestureParams.idle1 };

        // 动画状态
        this.animationTime = 0;
        this.lastTime = 0;

        // 回调函数
        this.onGestureChange = null;
        this.onGestureComplete = null;
    }

    /**
     * 播放动作
     */
    play(gesture, loop = false) {
        if (!this.availableGestures.includes(gesture)) {
            console.warn(`Gesture "${gesture}" not available`);
            return;
        }

        this.currentGesture = gesture;
        this.isPlaying = true;
        this.isLooping = loop;
        this.animationTime = 0;

        const params = this.gestureParams[gesture];

        // 非待机动作不自转循环
        if (params.type === 'gesture') {
            this.isLooping = false;
        }

        // 初始化参数
        this.currentParams = {
            ...params,
            startTime: 0
        };

        if (this.onGestureChange) {
            this.onGestureChange(gesture);
        }
    }

    /**
     * 停止动作
     */
    stop() {
        this.isPlaying = false;
        this.animationTime = 0;

        // 恢复到待机状态
        this.play('idle1', true);
    }

    /**
     * 更新动作（每帧调用）
     */
    update(deltaTime) {
        if (!this.isPlaying) return this.getCurrentParams();

        this.animationTime += deltaTime * 1000; // 转换为毫秒

        const params = this.gestureParams[this.currentGesture];
        const duration = params.duration || 1000;

        // 计算进度
        let progress = (this.animationTime % duration) / duration;

        // 点头动作特殊处理
        if (this.currentGesture === 'nod' && params.nodCycles) {
            progress = this.handleNodProgress(progress, params.nodCycles);
        }

        // 计算当前参数
        this.calculateGestureParams(progress, params);

        // 检查动作完成（非循环动作）
        if (!this.isLooping && this.animationTime >= duration) {
            this.isPlaying = false;
            this.animationTime = 0;

            if (this.onGestureComplete) {
                this.onGestureComplete(this.currentGesture);
            }

            // 恢复到待机
            this.play('idle1', true);
        }

        return this.getCurrentParams();
    }

    /**
     * 处理点头动作的进度
     */
    handleNodProgress(progress, cycles) {
        // 点头是来回的动作：低头抬头低头...
        const totalCycles = cycles * 2; // 一个完整周期包含低头和抬头
        const currentCycle = Math.floor(progress * totalCycles);
        const cycleProgress = (progress * totalCycles) % 1;

        // 使用正弦波实现平滑的点头
        return Math.sin(cycleProgress * Math.PI);
    }

    /**
     * 计算动作参数
     */
    calculateGestureParams(progress, params) {
        const type = params.type;

        if (type === 'idle') {
            // 待机动作使用正弦波实现平滑循环
            const sinValue = Math.sin(progress * Math.PI * 2);
            const cosValue = Math.cos(progress * Math.PI * 2);

            this.currentParams = {
                headTilt: (params.headTilt || 0) * sinValue * 0.3,
                headTurn: (params.headTurn || 0) * cosValue * 0.2,
                shoulderRaise: (params.shoulderRaise || 0) * sinValue * 0.2,
                armRaise: (params.armRaise || 0) * sinValue * 0.1,
                handMove: (params.handMove || 0) * cosValue * 0.3
            };
        } else if (type === 'gesture') {
            // 手势动作使用缓动函数
            const easedProgress = this.easeInOutCubic(progress);

            // 计算各阶段的参数
            if (this.currentGesture === 'wave') {
                this.currentParams = this.calculateWaveParams(easedProgress);
            } else if (this.currentGesture === 'nod') {
                this.currentParams = this.calculateNodParams(progress);
            } else if (this.currentGesture === 'point') {
                this.currentParams = this.calculatePointParams(easedProgress);
            } else if (this.currentGesture === 'shrug') {
                this.currentParams = this.calculateShrugParams(easedProgress);
            }
        }
    }

    /**
     * 挥手动作参数
     */
    calculateWaveParams(progress) {
        const armRaise = 30;
        const handMove = 45;

        if (progress < 0.3) {
            // 举起手臂
            const p = progress / 0.3;
            return {
                headTilt: 0,
                headTurn: 15 * p,
                shoulderRaise: 0,
                armRaise: armRaise * this.easeOutCubic(p),
                handMove: handMove * this.easeOutCubic(p)
            };
        } else if (progress < 0.8) {
            // 挥动手臂
            const p = (progress - 0.3) / 0.5;
            const waveMotion = Math.sin(p * Math.PI * 4) * 0.5 + 0.5;
            return {
                headTilt: 0,
                headTurn: 15,
                shoulderRaise: 0,
                armRaise: armRaise,
                handMove: handMove + waveMotion * 20
            };
        } else {
            // 放下手臂
            const p = (progress - 0.8) / 0.2;
            return {
                headTilt: 0,
                headTurn: 15 * (1 - p),
                shoulderRaise: 0,
                armRaise: armRaise * (1 - this.easeInCubic(p)),
                handMove: handMove * (1 - this.easeInCubic(p))
            };
        }
    }

    /**
     * 点头动作参数
     */
    calculateNodParams(progress) {
        const nodAngle = 10;
        // progress 已经是处理过的点头进度
        return {
            headTilt: nodAngle * progress,
            headTurn: 0,
            shoulderRaise: 0,
            armRaise: 0,
            handMove: 0
        };
    }

    /**
     * 指向动作参数
     */
    calculatePointParams(progress) {
        const armRaise = 40;

        if (progress < 0.4) {
            const p = progress / 0.4;
            return {
                headTilt: -5 * p,
                headTurn: 20 * p,
                shoulderRaise: 0,
                armRaise: armRaise * this.easeOutCubic(p),
                handMove: 0
            };
        } else {
            const p = (progress - 0.4) / 0.6;
            return {
                headTilt: -5 * (1 - p),
                headTurn: 20 * (1 - p),
                shoulderRaise: 0,
                armRaise: armRaise * (1 - this.easeInCubic(p)),
                handMove: 0
            };
        }
    }

    /**
     * 耸肩动作参数
     */
    calculateShrugParams(progress) {
        const shoulderRaise = 15;
        const armRaise = 10;
        const handMove = 5;

        if (progress < 0.3) {
            const p = progress / 0.3;
            const ep = this.easeOutCubic(p);
            return {
                headTilt: -3 * ep,
                headTurn: 0,
                shoulderRaise: shoulderRaise * ep,
                armRaise: armRaise * ep,
                handMove: handMove * ep
            };
        } else if (progress < 0.7) {
            const p = (progress - 0.3) / 0.4;
            return {
                headTilt: -3,
                headTurn: 0,
                shoulderRaise: shoulderRaise,
                armRaise: armRaise,
                handMove: handMove
            };
        } else {
            const p = (progress - 0.7) / 0.3;
            const ep = this.easeInCubic(p);
            return {
                headTilt: -3 * (1 - ep),
                headTurn: 0,
                shoulderRaise: shoulderRaise * (1 - ep),
                armRaise: armRaise * (1 - ep),
                handMove: handMove * (1 - ep)
            };
        }
    }

    /**
     * 获取当前动作参数
     */
    getCurrentParams() {
        return { ...this.currentParams };
    }

    /**
     * 获取当前动作名称
     */
    getCurrentGesture() {
        return this.currentGesture;
    }

    /**
     * 是否正在播放手势（而非待机）
     */
    isGesturePlaying() {
        const params = this.gestureParams[this.currentGesture];
        return params && params.type === 'gesture';
    }

    /**
     * 缓出函数
     */
    easeOutCubic(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    /**
     * 缓入函数
     */
    easeInCubic(t) {
        return t * t * t;
    }

    /**
     * 缓入缓出函数
     */
    easeInOutCubic(t) {
        return t < 0.5
            ? 4 * t * t * t
            : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }
}
