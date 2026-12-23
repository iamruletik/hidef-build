const HISTORY_MS = 10000
const SAMPLE_MS = 100
const READOUT_MS = 500
const FRAME_BUDGET_MS = 1000 / 60
const SLOW_FRAME_MS = FRAME_BUDGET_MS * 1.5
const GRAPH_MAX_MS = 80
const GRAPH_HEIGHT = 40
const WIDTH = 220
const HEIGHT = 88

export class FrameMonitor {
    constructor() {
        this.canvas = document.createElement('canvas')
        this.context = this.canvas.getContext('2d', { alpha: false })
        this.peaks = new Float32Array(HISTORY_MS / SAMPLE_MS)
        this.tick = this.tick.bind(this)
        this.reset = this.reset.bind(this)
    }

    setup() {
        if (!this.context || this.canvas.isConnected) return
        let scale = Math.min(window.devicePixelRatio || 1, 2)
        this.canvas.width = WIDTH * scale
        this.canvas.height = HEIGHT * scale
        this.context.scale(scale, scale)
        this.canvas.style.cssText = `
            position:fixed; bottom:calc(env(safe-area-inset-bottom, 0px) + 8px);
            left:8px; width:${WIDTH}px; height:${HEIGHT}px; z-index:2147483647;
            pointer-events:none; border-radius:6px;
        `
        document.body.append(this.canvas)
        document.addEventListener('visibilitychange', this.reset)
        this.reset()
    }

    reset() {
        cancelAnimationFrame(this.frame)
        this.previous = null
        this.frames = 0
        this.average = 0
        this.peaks.fill(0)
        if (!document.hidden) this.frame = requestAnimationFrame(this.tick)
    }

    tick(time) {
        this.frame = requestAnimationFrame(this.tick)
        let bucket = Math.floor(time / SAMPLE_MS)
        if (this.previous === null) {
            this.previous = this.readoutStart = time
            this.bucket = bucket
            this.draw()
            return
        }

        let interval = time - this.previous
        this.previous = time
        this.frames++
        let elapsed = time - this.readoutStart
        if (elapsed >= READOUT_MS) {
            this.average = elapsed / this.frames
            this.frames = 0
            this.readoutStart = time
        }

        //Keep the worst frame in each column so a single stall stays visible.
        let advance = bucket - this.bucket
        if (advance > 0) {
            this.peaks.copyWithin(0, advance)
            this.peaks.fill(0, -advance)
            this.bucket = bucket
        }
        let last = this.peaks.length - 1
        this.peaks[last] = Math.max(this.peaks[last], interval)
        if (advance > 0) this.draw()
    }

    draw() {
        let context = this.context
        let baseline = HEIGHT - 21
        let scale = GRAPH_HEIGHT / GRAPH_MAX_MS
        let peak = 0
        context.fillStyle = '#101116'
        context.fillRect(0, 0, WIDTH, HEIGHT)
        context.fillStyle = '#515560'
        context.fillRect(10, baseline - FRAME_BUDGET_MS * scale, WIDTH - 20, 1)
        for (let index = 0; index < this.peaks.length; index++) {
            let value = this.peaks[index]
            peak = Math.max(peak, value)
            context.fillStyle = value > SLOW_FRAME_MS ? '#ff5757' : '#64eab0'
            context.fillRect(10 + index * 2, baseline, 1.5, -Math.min(value * scale, GRAPH_HEIGHT))
        }
        context.fillStyle = '#ffffff'
        context.font = 'bold 14px monospace'
        let fps = this.average ? Math.round(1000 / this.average) : '--'
        context.fillText(fps + ' FPS', 10, 19)
        context.textAlign = 'right'
        context.fillText(this.average.toFixed(1) + ' ms', WIDTH - 10, 19)
        context.font = '11px monospace'
        context.fillStyle = '#c0c4ce'
        context.fillText('peak ' + Math.round(peak) + ' ms', WIDTH - 10, HEIGHT - 6)
        context.textAlign = 'left'
        context.fillText('10s / 60 Hz', 10, HEIGHT - 6)
    }

    destroy() {
        cancelAnimationFrame(this.frame)
        document.removeEventListener('visibilitychange', this.reset)
        this.canvas.remove()
    }
}
