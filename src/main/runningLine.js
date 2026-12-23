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

        this.media = gsap.matchMedia()
        this.media.add('(max-width: 991px)', () => {
            let chars = this.wrapper.querySelectorAll('.char-svg svg')
            let icons = this.wrapper.querySelectorAll('.icon-svg svg')
            let hide = gsap.timeline({
                scrollTrigger: {
                    trigger: this.wrapper.closest('[data-barba="container"]'),
                    start: 'top+=50 top',
                    invalidateOnRefresh: true,
                    toggleActions: 'play none none reverse'
                }
            })
            hide.to(chars, { y: () => this.wrapper.offsetHeight * 1.1, duration: 0.4, stagger: { from: 'end', amount: 0.35 }, ease: 'power2.in' })
            hide.to(icons, { autoAlpha: 0, duration: 0.35 }, 0)
        })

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
        this.media?.revert()
        this.timeline.kill()
    }
}
