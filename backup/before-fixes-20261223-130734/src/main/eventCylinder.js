import { gsap, ScrollTrigger, SplitText } from '../core/gsap'

export class EventCylinder {
    constructor(barbaContainer) {
        this.container = barbaContainer
        this.eventCylinderItems = barbaContainer.querySelectorAll('.event_archive-item')
        this.eventSection = barbaContainer.querySelector(".event_archive-section")
        this.eventSliderWrapper = barbaContainer.querySelector('.event_archive-slider-wrapper')
        this.eventSlider = barbaContainer.querySelector('.event_archive-slider')
        this.eventSliderTimeline = gsap.timeline({
            scrollTrigger: {
                trigger: this.eventSection,
                start: "top bottom",
                end: "bottom",
                scrub: 1,
                invalidateOnRefresh: true,
            }
        })
    }

    setVisible(visible) {
        this.archiveVisible = visible
        this.eventOrbitTween?.paused(!visible)
    }

    setup() {

        //Unhide All Slider Items
        this.eventCylinderItems.forEach((item) => {
            item.classList.remove("w-condition-invisible")
        })

        //Change Layout for CSS working properly
        this.eventSliderWrapper.prepend(this.eventSlider)

        this.createItemFog()

        this.eventSliderTimeline.set(this.eventSlider, {
            rotationZ: 0,
            rotationY: 0,
        })

        this.eventSliderTimeline.set(this.eventSliderWrapper, {
            rotationX: 0,
        })

        this.eventSliderTimeline.to(this.eventSliderWrapper, {
            rotationX: -45,
        })

        this.eventSliderTimeline.to(this.eventSlider, {
            rotationZ: -30,
            rotationY: 360,
            yPercent: -10,
            onUpdate: () => this.scheduleFog()
        }, "<")

        this.eventSliderTimeline.to(this.eventCylinderItems, {
            //bigger radius on mobile — matches the ≤991 scaled-up cylinder so cards don't bunch up
            "--zTranslation": () => window.matchMedia('(max-width: 991px)').matches ? "70vw" : "35vw",
        }, "<")

        this.eventCardsFanOut()

        this.updateItemFog()
    }

    //Cards start clustered at slot 1, scaled to 0. When the section is properly on screen they pop in
    //and sweep one direction around the ring into their slots (all deltas positive = same direction;
    //farther cards travel farther, everyone arrives together)
    eventCardsFanOut() {
        gsap.set(this.eventCylinderItems, { '--position': 1, '--cardScale': 0 })

        //Text block reveals with the fan-out: heading + paragraph lines from their masks, button fades up
        let textBlock = this.container.querySelector('.event_archive-content_text')
        let textSplit = null
        let button = null
        if (textBlock) {
            button = textBlock.querySelector('.default-button')
            textSplit = new SplitText(
                [textBlock.querySelector('.h4'), textBlock.querySelector('.large_paragraph')].filter(Boolean),
                { type: 'lines', mask: 'lines' }
            )
            gsap.set(textSplit.lines, { yPercent: 100 })
            if (button) gsap.set(button, { autoAlpha: 0, y: 20 })
        }

        ScrollTrigger.create({
            trigger: this.eventSection,
            start: 'top 60%',
            once: true,
            onEnter: () => {
                gsap.to(this.eventCylinderItems, {
                    '--position': (i) => i + 1,
                    '--cardScale': 1,
                    duration: 1,
                    stagger: 0.05,
                    ease: 'power2.inOut', //cubic
                    onUpdate: () => this.scheduleFog(),
                    onComplete: () => {
                        let angleStep = 360 / this.eventCylinderItems.length
                        this.cardAngles = Array.from(this.eventCylinderItems, (_, index) => index * angleStep)
                    }
                })

                //Slow independent orbit, started once the cards are in. Runs on its own property (--orbit)
                //so it never conflicts with the scrub's rotationY on .event_archive-slider or the fan-out's
                //--position — GSAP only overwrites tweens sharing a property. 360deg ≡ 0deg so repeat is
                //seamless. Fog reads --orbit too (see updateItemFog).
                this.eventOrbitTween = gsap.fromTo(this.eventCylinderItems,
                    { '--orbit': '0deg' },
                    {
                        '--orbit': '360deg',
                        paused: this.archiveVisible === false, duration: 60, ease: 'none', repeat: -1,
                        onUpdate: () => this.scheduleFog()
                    })

                if (textSplit) {
                    gsap.to(textSplit.lines, {
                        yPercent: 0,
                        duration: 0.8, stagger: 0.07, ease: 'power2.out'
                    })
                }

                if (button) {
                    gsap.to(button, {
                        autoAlpha: 1, y: 0,
                        duration: 0.6, ease: 'power2.out', delay: 0.3
                    })
                }
            }
        })
    }

    //Add a per-item fog overlay div (reused across items instead of hand-placed gradients)
    createItemFog() {
        this.eventCylinderItems.forEach((item) => {
            let fog = document.createElement('div')
            fog.classList.add('event-archive-item-gradient')
            item.appendChild(fog)
        })
    }

    scheduleFog() {
        if (this.fogPending) return
        this.fogPending = true
        queueMicrotask(() => {
            this.fogPending = false
            if (!this.destroyed) this.updateItemFog()
        })
    }

    updateItemFog() {
        let quantity = this.eventCylinderItems.length
        if (!quantity) return
        let globalRotationY = gsap.getProperty(this.eventSlider, "rotationY")
        let orbit = parseFloat(this.eventCylinderItems[0].style.getPropertyValue('--orbit')) || 0

        this.eventCylinderItems.forEach((item, i) => {
            //GSAP writes fractional positions inline until the fan-out settles.
            let ownAngle = this.cardAngles?.[i]
            if (ownAngle === undefined) {
                let position = parseFloat(item.style.getPropertyValue('--position')) || i + 1
                ownAngle = (position - 1) * (360 / quantity)
            }
            let combinedAngle = (ownAngle + globalRotationY + orbit) * (Math.PI / 180)
            let facing = Math.cos(combinedAngle) // 1 = facing camera (near), -1 = facing away (far)
            let fogOpacity = (1 - facing) / 2 // 0 near, 1 far

            item.style.setProperty('--fogOpacity', fogOpacity)
        })
    }

    destroy() {
        this.destroyed = true
        this.eventSliderTimeline.kill()
        this.eventOrbitTween?.kill()
    }
}
