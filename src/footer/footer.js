import { gsap, ScrollTrigger } from '../core/gsap'
import AirDatepicker from 'air-datepicker'
import SlimSelect from 'slim-select'
import 'slim-select/styles' // css
import localeEn from 'air-datepicker/locale/en'
import 'air-datepicker/air-datepicker.css'


export class Footer {

    constructor() {
        this.footer = document.querySelector('.footer-wrapper')
        this.bookingButton = document.querySelector('.booking_button')
        this.footerLogoInstance = document.querySelector('.footer-logo-instance-stretched')
        this.footerTrigger = document.querySelector('.footer-content-grid')
        this.footerEndTrigger = document.querySelector('.footer-content-container')
        this.footerDummy = document.querySelector('.footer-dummy')
    }

    setup(lenis) {
        this.lenis = lenis
        this.setHomeLayout(document.querySelector('[data-barba="container"]'))

        new SlimSelect({
            select: '#feedback',
            settings: {
                placeholderText: 'SELECT OPTION',
                showSearch: false
            }
        })

        gsap.matchMedia().add('(min-width: 992px)', () => {
            gsap.to(this.footerLogoInstance, {
                scrollTrigger: {
                    trigger: this.footerTrigger,
                    endTrigger: this.footerEndTrigger,
                    start: 'bottom bottom',
                    end: 'bottom bottom',
                    scrub: true,
                    refreshPriority: 1
                },
                height: '100%',
                ease: "none"
            })
        })

        if (this.footerDummy) { this.addLinksToFooter() }

        let datepicker = new AirDatepicker('#event-date', {
            locale: localeEn,
            dateFormat: 'MM/dd/yyyy',
        })

        this.scrollToFooter()

    }

    setHomeLayout(container) {
        this.footer.classList.toggle('is-home', container?.dataset.barbaNamespace === 'main')
    }

    scrollToFooter() {

        this.bookingButton.addEventListener('click', () => {
            //Close the menu first — its close calls lenis.start(), which the stop() below then overrides
            document.dispatchEvent(new CustomEvent('menuCloseRequest'))
            this.lenis.stop()
            this.lenis.scrollTo(this.footer, {
                force: true,
                onComplete: () => this.lenis.start()
            })
        })

        gsap.to(this.bookingButton, {
            yPercent: 100,
            y: () => (parseFloat(getComputedStyle(this.bookingButton).bottom) || 0) + 2,
            ease: 'expo.inOut',
            scrollTrigger: {
                trigger: this.footer,
                invalidateOnRefresh: true,
                start: 'top bottom',
                toggleActions: 'play none none reverse',
            }
        })

    }

    addLinksToFooter() {

        let itemsLeft = this.footerDummy.children[0]
        let itemsRight = this.footerDummy.children[1]

        let columnLeft = this.footer.querySelector('#footer-links-left-column')
        let columnRight = this.footer.querySelector('#footer-links-right-column')



        itemsRight.querySelectorAll('[data-link-name]').forEach((link) => {

            let name = link.dataset.linkName
            let url = link.dataset.linkUrl

            let element = document.createElement('a')
            element.classList.add('link-element')
            element.href = url
            element.innerHTML = `<div>${name}</div>`


            columnRight.append(element)

        })


        itemsLeft.querySelectorAll('[data-link-name]').forEach((link) => {

            let name = link.dataset.linkName
            let url = link.dataset.linkUrl

            let element = document.createElement('a')
            element.classList.add('link-element')
            element.href = url
            element.innerHTML = `<div>${name}</div>`


            columnLeft.append(element)

        })






    }

    update() {
        ScrollTrigger.refresh()
    }


}