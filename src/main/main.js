import { gsap, ScrollTrigger, SplitText } from '../core/gsap'
import { BasePage } from '../core/BasePage'
import { mountServiceFolders } from '../core/serviceFolders'
import { ProjectsSlider } from './projectsSlider'
import { EventCylinder } from './eventCylinder'
import { RunningLine } from './runningLine'

export class MainPage extends BasePage {
    constructor(barbaContainer, lenis) {
        super(barbaContainer)
        this.lenis = lenis
        this.heroBottomContent = barbaContainer.querySelector('.hero_bottom_content')
        this.heroSplit = null
        this.projects = new ProjectsSlider(this)
        this.runningLine = new RunningLine(barbaContainer)
        this.cylinder = new EventCylinder(barbaContainer)
    }

    setup() {
        this.runningLine.setup()
        this.projects.setup()
        mountServiceFolders(this, { home: true })

        let observer = this.addObserver(new IntersectionObserver(entries => {
            for (let entry of entries) {
                let section = entry.target === this.cylinder.eventSection ? this.cylinder : this.runningLine
                section.setVisible(entry.isIntersecting)
            }
        }))
        observer.observe(this.runningLine.wrapper)
        observer.observe(this.cylinder.eventSection)

        this.cylinder.setup()
        this.heroBottomAnimation()
    }

    run() {
        this.runningLine.run()
    }

    //Hero bottom block: split once, parked hidden below its line masks. Revealed via revealHeroBottom()
    //(preloader end / barba enter), hidden back into the mask as soon as scrolling starts
    heroBottomAnimation() {
        if (!this.heroBottomContent) return

        this.heroSplit = new SplitText(this.heroBottomContent, { type: 'lines', mask: 'lines' })
        gsap.set(this.heroSplit.lines, { yPercent: 100 })

        //Hide upward into the mask once the user scrolls past 50px; comes back at the top
        gsap.fromTo(this.heroSplit.lines,
            { yPercent: 0 },
            {
                yPercent: -100,
                stagger: 0.03,
                duration: 0.5,
                ease: 'power2.in',
                immediateRender: false, //don't stomp the pre-reveal hidden state (yPercent 100)
                scrollTrigger: {
                    trigger: this.container,
                    start: 'top+=50 top',
                    toggleActions: 'play none none reverse'
                }
            })
    }

    //Lines rise up out of the mask into place.
    //No overwrite here — overwrite:true would kill the ScrollTrigger-attached hide tween (not yet played)
    revealHeroBottom() {
        if (!this.heroSplit) return
        gsap.to(this.heroSplit.lines, {
            yPercent: 0,
            stagger: 0.06,
            duration: 0.8,
            ease: 'power2.out'
        })
    }

    destroy() {
        super.destroy()
        this.projects.destroy()
        this.runningLine.destroy()
        this.cylinder.destroy()

        ScrollTrigger.getAll().forEach(trigger => {
            if (trigger.trigger && this.container.contains(trigger.trigger)) trigger.kill()
        })
    }
}
