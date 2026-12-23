import { gsap } from '../core/gsap'

export class RunningLine {
    constructor(barbaContainer) {
        this.wrapper = barbaContainer.querySelector('.running_line')
        this.items = barbaContainer.querySelectorAll('.running_line_container')
        this.timeline = gsap.timeline({ paused: true })
    }

    setup() {
        let style = window.getComputedStyle(this.wrapper)
        let gap = parseFloat(style.getPropertyValue('gap'))
        let distance = this.items[0].offsetWidth + gap

        this.timeline.to(this.items, {
            x: -distance,
            ease: 'none',
            duration: 40,
            repeat: -1
        })
    }

    setVisible(visible) {
        this.visible = visible
        if (this.started) this.timeline.paused(!visible)
    }

    run() {
        this.started = true
        if (this.visible !== false) this.timeline.play()
    }

    destroy() {
        this.timeline.kill()
    }
}
