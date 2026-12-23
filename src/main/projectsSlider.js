import { gsap, SplitText } from '../core/gsap'

export class ProjectsSlider {
    constructor(page) {
        this.page = page
        this.container = page.container
        this.lenis = page.lenis
        this.projectsCounter = this.container.querySelector('.bottom_content-number')
        this.dummyProjectsObject = this.container.querySelector('.dummy-all-project-counter')
        this.projectsSliderContainer = this.container.querySelector('.projects-container-slider')
        this.projectsSliderItemDummy = this.container.querySelector('.projects-slider-cards-item')
        this.dummyProjectsInfo = this.container.querySelector('.dummy-projects-info')
    }

    setup() {
        this.countProjects()
        this.createCards()
        this.initSlider()
    }

    countProjects() {
        let projects = this.dummyProjectsObject.querySelectorAll('.w-dyn-item')
        this.dummyProjectsObject.remove()
        this.projectsCounter.innerHTML = projects.length
    }

    initSlider() {
        let slider = this
        let container = this.projectsSliderContainer.querySelector('.slider_cards')
        let cards = [...container.querySelectorAll('.projects-slider-cards-item')]
        let originalTotal = cards.length

        if (originalTotal === 0) return //no projects at all — nothing to build a slider from

        //≤991: skip the stacked-deck intro, start the slider in its working state (see the introStackReveal
        //branch below). Evaluated at setup, not live — the intro is a structural scroll-timeline
        let isMobile = window.matchMedia('(max-width: 991px)').matches

        const DURATION = 0.7
        let rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize)
        const GAP = rootFontSize * 3
        let cardWidth = cards[0].offsetWidth
        let cardHeight = cards[0].offsetHeight
        let CARD_STEP = cardWidth + GAP

        let containerWidth = container.offsetWidth
        let desiredVisibleCount = Math.max(1, Math.ceil((containerWidth + GAP) / CARD_STEP))

        //Not enough real projects to fill the visible slots plus one off-screen card to cycle
        //in — clone the existing cards (cycling through the original set) until there are enough.
        //Content repeats, but the slider still has real, independent DOM nodes to animate as if infinite.
        //Padded total is rounded up to a full multiple of originalTotal — a partial cycle would break
        //the repeat where the array wraps (e.g. 1,2,1,2,1 puts two "1"s next to each other at the seam)
        let requiredTotal = isMobile ? desiredVisibleCount + 2 : desiredVisibleCount + 1
        if (originalTotal < requiredTotal) {
            let paddedTotal = Math.ceil(requiredTotal / originalTotal) * originalTotal
            let originalCards = cards.slice()
            while (cards.length < paddedTotal) {
                let clone = originalCards[cards.length % originalTotal].cloneNode(true)
                clone.style.opacity = '' //cloned from source markup — reset below, not inherited
                container.appendChild(clone)
                cards.push(clone)
            }
        }

        let total = cards.length
        const VISIBLE_COUNT = Math.min(desiredVisibleCount, total - 1)

        //Exactly one card is "active" (opacity 1) at rest — the rest sit at 0.5. Authoritative here
        //rather than relying on createCards' initial paint, since cloneNode would otherwise copy
        //the source card's opacity onto every one of its duplicates
        cards.forEach(card => { card.style.opacity = 0.5 })
        cards[total - 1].style.opacity = 1

        //Desktop: container is half-viewport-wide, so flush-right (containerWidth - cardWidth) lands the
        //active card at viewport center. ≤991: container is full width, so flush-right would hit the screen
        //edge — center it within the container instead.
        let activeX = isMobile ? (containerWidth - cardWidth) / 2 : containerWidth - cardWidth

        function getSlotPositionX(slotIndex) {
            return activeX - (VISIBLE_COUNT - 1 - slotIndex) * CARD_STEP
        }

        let head = total - 1
        let animating = false

        //Pagination "current / total" shows the real project count, not the padded clone count —
        //head cycles through the padded range, so wrap it back to the original project's own index
        let pagination = this.container.querySelector('.projects-content-pagination')
        function updatePagination() {
            if (pagination) pagination.textContent = `${originalTotal - (head % originalTotal)} / ${originalTotal}`
        }

        gsap.set(container, { height: cardHeight })

        function getCardAtSlot(slotIndex) {
            return cards[((head - (VISIBLE_COUNT - 1) + slotIndex) % total + total) % total]
        }

        //Place Cards
        cards.forEach(card => gsap.set(card, { display: 'none' }))

        for (let slotIndex = 0; slotIndex < VISIBLE_COUNT; slotIndex++) {
            gsap.set(getCardAtSlot(slotIndex), {
                display: '',
                x: getSlotPositionX(slotIndex),
            })
        }

        //Intro Stack Reveal — cards start stacked with their bottom edge 1.25rem above this
        //section's top (i.e. still sitting in the screen above), scaled down (fan depth capped
        //at the front 3, everything behind that sits underneath the 3rd card, unchanged).
        //Phase 1 (scrubbed to scroll, between screen 1 and this one) drops the stack straight
        //down into resting height while scaling up — x stays put. Once the section has fully
        //scrolled into place, the scrub is killed (locked forward, no reversing) and phase 2
        //takes over as a plain one-shot tween that unstacks the cards sideways into their real
        //slot positions. Slider only becomes interactive once phase 2 completes.
        let viewportWidth = window.innerWidth
        let sliderActivated = false

        const activateSlider = () => {
            if (sliderActivated) return
            sliderActivated = true
            if (this.dropTimeline) resizeCards()

            let previousButton = this.container.querySelector('[data-slider-prev]')
            let nextButton = this.container.querySelector('[data-slider-next]')
            if (previousButton) this.page.addListener(previousButton, 'click', () => isMobile ? snapTo(motion.index - 1) : slideLeft())
            if (nextButton) this.page.addListener(nextButton, 'click', () => isMobile ? snapTo(motion.index + 1) : slideRight())
        }

        const introStackReveal = () => {
            const STACK_SCALE = 0.2
            const STACK_FAN_STEP = 12 // px per card while stacked, just enough to read as a deck
            const STACK_FAN_SCALE_STEP = 0.05 // scale reduction per depth level while stacked
            const STACK_FAN_DEPTH = 4 // only the front 3 cards fan out, the rest sit underneath the 3rd
            //True VISUAL gap between the deck's bottom edge and the section top (scale-independent now
            //that stackDropY compensates for center-origin scaling). The cardHeight term reproduces the
            //original eyeballed position from the 0.3-scale era — tune this line alone to move the deck.
            const STACK_BOTTOM_OFFSET = 1.25 * rootFontSize + cardHeight * 0.35

            let visibleCards = Array.from({ length: VISIBLE_COUNT }, (_, slotIndex) => getCardAtSlot(slotIndex))
            let visibleDescriptions = visibleCards.map(card => card.querySelector('.cards_item-description'))
            let stackAnchorX = getSlotPositionX(VISIBLE_COUNT - 1) // front/active card's own final x

            function fanDepth(slotIndex) {
                return Math.min(VISIBLE_COUNT - 1 - slotIndex, STACK_FAN_DEPTH - 1)
            }

            function fannedStackX(slotIndex) {
                return stackAnchorX - fanDepth(slotIndex) * STACK_FAN_STEP
            }

            function fannedStackScale(slotIndex) {
                return STACK_SCALE - fanDepth(slotIndex) * STACK_FAN_SCALE_STEP
            }

            //Distance from the cards' natural resting position up to "1.25rem above the section top".
            //Scale is center-origin, so the VISUAL bottom edge sits cardHeight*(1-scale)/2 above the
            //unscaled one — compensate, or the gap grows as STACK_SCALE shrinks
            let section = this.projectsSliderContainer.parentElement
            //console.log(section)
            let sectionTop = section.getBoundingClientRect().top
            let naturalBottom = container.getBoundingClientRect().bottom - sectionTop
            let stackDropY = -STACK_BOTTOM_OFFSET - naturalBottom + cardHeight * (1 - STACK_SCALE) / 2

            //x starts at the fanned deck position
            gsap.set(visibleCards, {
                x: (slotIndex) => fannedStackX(slotIndex),
            })
            gsap.set(visibleDescriptions, { opacity: 0 })

            //"SEE OUR PROJECTS" next to the stacked deck — wrapper is the mask, inner text rolls
            //down into it as soon as the cards start scrolling
            let stackText = document.createElement('div')
            stackText.classList.add('stack-side-text')
            stackText.innerHTML = '<div>SEE OUR<br>PROJECTS</div>'
            container.append(stackText)

            //Deck's visual right edge: front card's center + half its scaled width, plus a 1rem gap.
            //Vertically centered on the deck (scale is center-origin, so the center Y doesn't move)
            let deckRightX = stackAnchorX + cardWidth / 2 + (cardWidth * STACK_SCALE) / 2 + rootFontSize
            gsap.set(stackText, { x: deckRightX, y: stackDropY + cardHeight / 2, yPercent: -50 })

            const dropTimeline = this.dropTimeline = gsap.timeline({
                scrollTrigger: {
                    trigger: section,
                    start: 'top bottom',
                    end: '25% 0%',
                    scrub: false,
                    once: true,
                }
            })

            //Phase 1 — drop in from above + scale up (per-card fan scale)
            //Same duration/ease as the x-spread below so drop, scale and unstack all travel together
            dropTimeline.from(visibleCards, {
                y: stackDropY,
                scale: (slotIndex) => fannedStackScale(slotIndex),
                opacity: 1,
                duration: 1.6,
                ease: 'power2.inOut',
                immediateRender: true,
            })

            //Phase 2 — unstack sideways into the row, played together with phase 1 ("<").
            //Longer duration = bigger share of the scrubbed scroll distance, so the spread reads slower
            dropTimeline.to(visibleCards, {
                onStart: () => gsap.set(container, { zIndex: 0 }),
                x: (slotIndex) => getSlotPositionX(slotIndex),
                duration: 1.6,
                stagger: 0.09,
                ease: 'power2.inOut',
            }, "<")

            //Text rolls down into its mask over the first stretch of the scroll
            dropTimeline.to(stackText.firstChild, {
                yPercent: 100,
                ease: 'none',
                duration: 0.3,
            }, 0)

            dropTimeline.to(visibleDescriptions, {
                opacity: 1,
                duration: 0.6,
                onStart: () => revealDescriptionBlock(), //desc block rides in with the unstack
                onComplete: () => {
                    activateSlider()
                }
            }, "<+=0.9") //~35% into the 2.6 unstack — same proportion "<+=0.5" was in the 1.4 era, keeps the snap distance (and so its speed) as before

        }

        if (isMobile) {
            gsap.set(container, { zIndex: 0 }) //mark as already-unstacked so the transition hide (toggleStackedSliderCards) leaves it
            activateSlider()                    //wire prev/next now — no intro to wait on
        } else {
            introStackReveal()
        }
        updatePagination()

        function resizeCards() {
            if (!sliderActivated || !container.isConnected) return
            let activeCard = cards[head]
            if (!activeCard.offsetWidth || !activeCard.offsetHeight) return
            let width = window.innerWidth
            if (width === viewportWidth && activeCard.offsetWidth === cardWidth && activeCard.offsetHeight === cardHeight) return
            if (animating) slider.slideTimeline?.progress(1)
            else slider.slideTimeline?.kill()
            drag = null
            viewportWidth = width
            cardWidth = cards[head].offsetWidth
            cardHeight = cards[head].offsetHeight
            CARD_STEP = cardWidth + parseFloat(getComputedStyle(document.documentElement).fontSize) * 3
            isMobile = window.matchMedia('(max-width: 991px)').matches
            slider.sizeWrapper(cards[head])
            activeX = (container.offsetWidth - cardWidth) / (isMobile ? 2 : 1)
            gsap.set(container, { height: cardHeight })
            if (isMobile) return showMobileCards()
            gsap.set(cards, { display: 'none', opacity: 0.5, scale: 1 })
            gsap.set(cards[head], { opacity: 1 })
            for (let slot = 0; slot < VISIBLE_COUNT; slot++) {
                gsap.set(getCardAtSlot(slot), { display: 'flex' })
                gsap.set(getCardAtSlot(slot), { x: getSlotPositionX(slot) })
            }
        }
        this.page.addListener(window, 'resize', resizeCards)

        //Mobile Drag
        let motion = { index: head }
        let drag
        let wrap = gsap.utils.wrap(0, total)
        let wrapDistance = gsap.utils.wrap(-total / 2, total / 2)
        let positions = cards.map(card => gsap.quickSetter(card, 'x', 'px'))

        function positionCards() {
            cards.forEach((card, index) => {
                let distance = wrapDistance(index - motion.index)
                positions[index](activeX + distance * CARD_STEP)
                card.style.opacity = 1 - Math.min(1, Math.abs(distance)) * 0.5
            })
        }

        function showMobileCards() {
            motion.index = head
            gsap.set(cards, { display: 'flex', scale: 1, y: 0 })
            positionCards()
        }

        function snapTo(index) {
            let target = Math.round(index)
            head = wrap(target)
            updatePagination()
            updateDescriptionBlock(head)
            slider.slideTimeline?.kill()
            slider.slideTimeline = gsap.to(motion, {
                index: target, duration: 0.4, ease: 'power2.out', onUpdate: positionCards
            })
        }

        if (isMobile) showMobileCards()
        this.page.addListener(container, 'pointerdown', event => {
            if (!isMobile || !event.isPrimary || event.button !== 0) return
            slider.slideTimeline?.kill()
            drag = { id: event.pointerId, x: event.clientX, index: motion.index }
            container.setPointerCapture(event.pointerId)
        })
        this.page.addListener(container, 'pointermove', event => {
            if (drag?.id !== event.pointerId) return
            motion.index = drag.index + (drag.x - event.clientX) / CARD_STEP
            positionCards()
        })
        let release = event => {
            if (drag?.id !== event.pointerId) return
            drag = null
            snapTo(motion.index)
        }
        for (let type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            this.page.addListener(container, type, release)
        }

        //Slide Left
        function slideLeft() {
            if (animating) return
            animating = true

            let outgoing = getCardAtSlot(0)
            let oldActive = getCardAtSlot(VISIBLE_COUNT - 1)
            let newHead = (head + 1) % total
            let incoming = cards[newHead]
            let visibleCards = Array.from({ length: VISIBLE_COUNT }, (_, slotIndex) => getCardAtSlot(slotIndex))

            gsap.set(incoming, { display: 'flex', x: getSlotPositionX(VISIBLE_COUNT - 1), scale: 0, opacity: 0, transformOrigin: '50% 50%' })

            const tl = slider.slideTimeline = gsap.timeline({
                onComplete: () => {
                    gsap.set(outgoing, { display: 'none' })
                    animating = false
                },
                onStart: () => {
                    head = newHead
                    updateDescriptionBlock(head)
                    updatePagination()
                }
            })

            tl.to(visibleCards, { x: `-=${CARD_STEP}`, duration: DURATION, ease: 'expo.inOut' })
            tl.to(oldActive, { opacity: 0.5, duration: DURATION }, '<')
            tl.to(incoming, { scale: 1, opacity: 1, duration: DURATION, ease: 'expo.inOut' }, `<+${DURATION / 2}`)
        }

        //Slide Right
        function slideRight() {
            if (animating) return
            animating = true

            let activeCard = cards[head]
            let newHead = (head - 1 + total) % total
            let newActiveCard = cards[newHead]
            let incoming = cards[((head - VISIBLE_COUNT) % total + total) % total]
            let slidingCards = Array.from({ length: VISIBLE_COUNT - 1 }, (_, slotIndex) => getCardAtSlot(slotIndex))

            gsap.set(incoming, { display: 'flex', x: getSlotPositionX(-1), scale: 1, opacity: 0, transformOrigin: '50% 50%' })
            gsap.set(activeCard, { transformOrigin: '50% 50%' })

            const tl = slider.slideTimeline = gsap.timeline({
                onComplete: () => {
                    animating = false
                },
                onStart: () => {
                    head = newHead
                    updateDescriptionBlock(head)
                    updatePagination()
                }
            })

            tl.to(activeCard, {
                scale: 0,
                opacity: 0,
                duration: DURATION,
                ease: 'expo.inOut',
                onComplete: () => gsap.set(activeCard, { display: 'none' })
            })

            tl.to([...slidingCards, incoming], { x: `+=${CARD_STEP}`, duration: DURATION, ease: 'expo.out' }, `<+${DURATION / 2}`)
            tl.to(incoming, { opacity: 0.5, duration: DURATION }, '<')
            tl.to(newActiveCard, { opacity: 1, duration: DURATION }, '<')
        }

        //Single Description Block — one instance (the Webflow original), text swapped per project.
        //No clones: .default-label is static, the title/paragraph get new text, the button gets a new href.
        let descriptionContainer = this.projectsSliderContainer.parentElement.querySelector('.projects_container-description')
        let projectsData = this.projectsData
        let titleElement = descriptionContainer?.querySelector('.h3')
        let labelElement = descriptionContainer?.querySelector('.large_paragraph')
        let linkElement = descriptionContainer?.querySelector('.default-button')

        let activeDescIndex = head
        let descriptionGroup = [titleElement, descriptionContainer?.querySelector('.description_content'), linkElement]
        const DESCRIPTION_OFFSET = 20
        const DESCRIPTION_EXIT = 0.4

        function setDescriptionContent(index) {
            //index may run over the padded clone range — wrap back to the real project it repeats
            let projectData = projectsData[index % projectsData.length]
            titleElement.textContent = projectData.dummyName
            labelElement.textContent = projectData.dummyLabel
            linkElement.href = projectData.link
        }

        if (titleElement && labelElement && linkElement) {
            setDescriptionContent(head)
            //Hidden until the cards unstack — revealDescriptionBlock brings it in from the dropTimeline scrub.
            //On mobile there's no unstack, so leave it visible (working state)
            if (!isMobile) gsap.set(descriptionContainer, { autoAlpha: 0 })
        }

        //One-shot reveal, fired from the intro scrub while the cards unstack: title + paragraph lines
        //drop in from the top of their masks, static label and button fade up after.
        //Also snaps the page slowly onto the section so the intro finishes framed.
        let lenis = this.lenis
        let sliderSection = this.container.querySelector('#projects-slider')

        //Bottom text block (counter + blurb + link) reveals together with the description
        let bottomBlock = this.container.querySelector('.bottom_content-text')
        let bottomTexts = bottomBlock ? [bottomBlock.querySelector('.bottom_content-number'), bottomBlock.querySelector('.bottom_content-text_container > div')].filter(Boolean) : []
        let bottomLink = bottomBlock?.querySelector('.link-element')
        if (bottomBlock && !isMobile) gsap.set(bottomBlock, { autoAlpha: 0 }) //mobile: no intro, keep visible

        let descRevealed = false
        function revealDescriptionBlock() {
            if (descRevealed || !titleElement) return
            descRevealed = true

            if (lenis && sliderSection) lenis.scrollTo(sliderSection, { duration: 1.2, lock: true })

            gsap.set(descriptionContainer, { autoAlpha: 1 })
            if (bottomBlock) gsap.set(bottomBlock, { autoAlpha: 1 })

            let split = new SplitText([titleElement, labelElement, ...bottomTexts], { type: 'lines', mask: 'lines' })
            gsap.from(split.lines, {
                yPercent: -100,
                duration: 0.7, stagger: 0.07, ease: 'power2.out',
                onComplete: () => split.revert()
            })

            let staticLabel = descriptionContainer.querySelector('.default-label')
            let fadeTargets = [staticLabel, linkElement, bottomLink].filter(Boolean)

            //.link-element has a CSS opacity transition that fights GSAP's per-tick updates
            //(element lags at ~0 the whole tween) — suspend it while animating, restore for hover
            gsap.set(fadeTargets, { transition: 'none' })
            gsap.from(fadeTargets, {
                autoAlpha: 0, y: 20,
                duration: 0.6, stagger: 0.08, ease: 'power2.out', delay: 0.2,
                onComplete: () => gsap.set(fadeTargets, { clearProps: 'transition' })
            })
        }

        let requestedIndex = head
        function updateDescriptionBlock(newIndex) {
            if (!descriptionGroup.every(Boolean) || !labelElement) return
            requestedIndex = newIndex
            if (activeDescIndex === newIndex || slider.descriptionTimeline) return
            let label = descriptionContainer.querySelector('.default-label')
            let controls = [label, linkElement].filter(element => element?.offsetWidth)
            let split = new SplitText([titleElement, labelElement], {
                type: 'lines', mask: 'lines', linesClass: 'project-card-line'
            })
            let timeline = slider.descriptionTimeline = gsap.timeline()
            timeline.to(split.lines, {
                yPercent: 130, duration: DESCRIPTION_EXIT, stagger: { amount: 0.14 }, ease: 'power2.in'
            })
            timeline.to(controls, {
                autoAlpha: 0, y: DESCRIPTION_OFFSET, duration: DESCRIPTION_EXIT, stagger: 0.08, ease: 'power2.in'
            }, 0.12)
            timeline.call(() => {
                split.revert()
                activeDescIndex = requestedIndex
                setDescriptionContent(activeDescIndex)
                let incoming = new SplitText([titleElement, labelElement], {
                    type: 'lines', mask: 'lines', linesClass: 'project-card-line'
                })
                let reveal = slider.descriptionTimeline = gsap.timeline({
                    onComplete: () => {
                        incoming.revert()
                        slider.descriptionTimeline = null
                        if (requestedIndex !== activeDescIndex) updateDescriptionBlock(requestedIndex)
                    }
                })
                reveal.from(incoming.lines, {
                    yPercent: -130, duration: DURATION, stagger: 0.06, ease: 'power2.out'
                })
                reveal.fromTo(controls, { autoAlpha: 0, y: -DESCRIPTION_OFFSET },
                    { autoAlpha: 1, y: 0, duration: DURATION, stagger: 0.1, ease: 'power2.out' }, 0.18)
            })
        }
    }

    sizeWrapper(card) {
        let controlsContainer = this.container.querySelector('.projects-content-buttons')
        let rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize)
        //Desktop: half-viewport + half-card offset so the active card lands off-center in the layout.
        //≤991: full viewport width so the card just centers itself.
        this.projectsSliderContainer.style.width = window.matchMedia('(max-width: 991px)').matches
            ? "100%"
            : (window.innerWidth / 2 + card.offsetWidth / 2) / rootFontSize + "rem"
        controlsContainer.style.width = card.offsetWidth / rootFontSize + "rem"
        //Desktop: buttons ride the container's right edge (= viewport center, since container is half-width).
        //≤991: container is full width, so right-edge = page edge — true-center them instead.
        if (window.matchMedia('(max-width: 991px)').matches) {
            controlsContainer.style.right = 'auto'
            controlsContainer.style.left = '50%'
            controlsContainer.style.transform = 'translateX(-50%)'
        } else {
            controlsContainer.style.removeProperty('right')
            controlsContainer.style.removeProperty('left')
            controlsContainer.style.removeProperty('transform')
        }
    }

    createCards() {
        this.sizeWrapper(this.projectsSliderItemDummy)
        this.projectsSliderItemDummy.remove()

        //Get Data
        let projects = this.dummyProjectsInfo.querySelectorAll('.dummy-projects-info-item')
        this.dummyProjectsInfo.remove()
        //console.log(projects.length)

        const data = [...projects].map(el => ({
            ...el.dataset,
            image: el.querySelector('img'),
            link: el.querySelector('.dummy-projects-info-link').href
        }))
        this.projectsData = data

        let sliderContainer = this.projectsSliderContainer.querySelector('.slider_cards')

        data.forEach((project, i) => {
            let counter = data.length - i
            let card = createItem(project.image, project.dummyDate, counter)
            sliderContainer.append(card)
        })

        function createItem(img, date, count) {

            let element = document.createElement('div')
            element.classList.add('projects-slider-cards-item')

            element.innerHTML = `

                            <div class="cards_item-img">
                                    <img src="${img.src}" loading="lazy" width="301" alt="" class="image">
                                </div>
                                <div class="cards_item-description">
                                    <div class="cards_item-number">
                                        <div class="dot"></div><div>${count}</div>
                                    </div>
                                <div class="cards_item-date">
                                    <div>${date}</div>
                                </div>
                            </div>
                        `
            return element
        }

    }

    destroy() {
        this.dropTimeline?.kill()
        this.slideTimeline?.kill()
        this.descriptionTimeline?.kill()
    }
}
