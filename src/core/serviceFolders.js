import { setupServiceFolders } from './serviceCounts'
import { gsap, SplitText, ScrollTrigger } from './gsap'
import Swiper from 'swiper'
import { Navigation, Pagination, Autoplay } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/pagination'

const BOOKING_CLEARANCE_REM = 4
const PARALLAX_REM = 2
const PIN_OFFSET = 0.1
const MOBILE_QUERY = '(max-width: 991px)'

function sizeSlider(folder, mobile) {
    let slider = folder.querySelector('.service-content-slider')
    if (!slider) return
    if (mobile) {
        slider.style.removeProperty('height')
        return
    }

    let content = folder.querySelector('.service-content')
    let right = folder.querySelector('.service-content-right')
    let name = folder.querySelector('.service-content-name')
    let style = getComputedStyle(content)
    let padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
    let gap = parseFloat(getComputedStyle(right).rowGap) || 0
    slider.style.height = Math.max(0, content.clientHeight - padding - gap - name.offsetHeight) + 'px'
}

export function mountServiceFolders(page, { home = false } = {}) {
    let wrapper = page.container.querySelector('.services-sticky-wrapper')
    let folders = [...page.container.querySelectorAll('.services-sticky-container')]
    if (!wrapper || !folders.length) return

    //Count projects before removing the Webflow collection wrapper.
    setupServiceFolders(page.container)
    wrapper.querySelector('.w-dyn-list')?.remove()
    let states = new Map()
    let observer = page.addObserver(new IntersectionObserver(entries => {
        updateVisibleFolders(states, entries)
    }, { threshold: [0, 0.05, 0.1, 0.2] }))

    for (let folder of folders) {
        wrapper.append(folder)
        states.set(folder, prepareFolder(page, folder))
        observer.observe(folder)
    }

    updateFolderImages(states, 0)
    page.ctx.add(() => {
        let width = wrapper.clientWidth
        let refreshLines = () => {
            if (width === wrapper.clientWidth) return
            width = wrapper.clientWidth
            for (let [folder, state] of states) {
                state.animation?.revert()
                state.animation = null
                state.reveal = null
                if (!state.revealed) prepareReveal(folder, state)
            }
        }
        ScrollTrigger.addEventListener('refreshInit', refreshLines)
        let media = gsap.matchMedia()
        media.add('(min-width: 992px)', () => pinFolders(page, wrapper, folders, home))
        media.add(MOBILE_QUERY + ' and (prefers-reduced-motion: no-preference)', () => {
            for (let folder of folders.slice(1)) {
                gsap.fromTo(folder, { y: 0 }, {
                    y: () => -PARALLAX_REM * parseFloat(getComputedStyle(document.documentElement).fontSize),
                    ease: 'none',
                    scrollTrigger: {
                        trigger: folder,
                        start: 'top bottom',
                        end: 'top center',
                        scrub: true,
                        invalidateOnRefresh: true
                    }
                })
            }
        })
        return () => {
            ScrollTrigger.removeEventListener('refreshInit', refreshLines)
            media.revert()
            for (let state of states.values()) state.animation?.revert()
        }
    })
}

function prepareFolder(page, folder) {
    sizeSlider(folder, window.matchMedia(MOBILE_QUERY).matches)
    let slider = folder.querySelector('.service-content-slider')
    let swiper = slider && createFolderSlider(page, slider)
    let images = [...folder.querySelectorAll('.service-content-slider .swiper-slide img')].map(image => ({
        image, source: image.getAttribute('src'), candidates: image.getAttribute('srcset')
    }))
    let state = { swiper, images, loaded: true, visible: false, revealed: false }
    prepareReveal(folder, state)
    return state
}

function prepareReveal(folder, state) {
    state.animation = gsap.context(() => {
        state.reveal = revealFolderContent(folder)
    }, folder)
}

function updateFolderImages(states, frontIndex) {
    let index = 0
    for (let state of states.values()) {
        let needed = Math.abs(index++ - frontIndex) <= 1
        if (state.loaded === needed) continue
        state.loaded = needed
        for (let { image, source, candidates } of state.images) {
            if (needed) {
                if (candidates) image.setAttribute('srcset', candidates)
                if (source) image.setAttribute('src', source)
            } else {
                image.removeAttribute('srcset')
                image.removeAttribute('src')
            }
        }
    }
}

function updateVisibleFolders(states, entries) {
    for (let entry of entries) {
        let state = states.get(entry.target)
        state.visible = window.matchMedia(MOBILE_QUERY).matches
            ? entry.isIntersecting && entry.intersectionRect.height >= 0.2 * Math.min(entry.boundingClientRect.height, entry.rootBounds?.height || window.innerHeight)
            : entry.intersectionRatio >= 0.2
        if (state.visible && !state.revealed) {
            state.revealed = true
            state.reveal.play()
        }
    }

    //Stacked folders still intersect behind the front folder.
    let front
    for (let state of states.values()) {
        if (state.visible) front = state
    }
    if (front) updateFolderImages(states, [...states.values()].indexOf(front))
    for (let state of states.values()) {
        let autoplay = state.swiper?.autoplay
        if (!autoplay || !state.swiper.params.loop) continue
        if (state === front && !autoplay.running) autoplay.start()
        if (state !== front && autoplay.running) autoplay.stop()
    }
}

//Folder image slider with a custom cursor. Loop/autoplay only when there's more than one slide.
function createFolderSlider(page, sliderContainer) {
    let slideCount = sliderContainer.querySelectorAll('.swiper-slide').length
    if (slideCount === 0) return null

    let swiperElement = sliderContainer.querySelector('.swiper')

    let pagination = document.createElement('div')
    pagination.classList.add('swiper-pagination')
    swiperElement.append(pagination)

    //Loop/autoplay only make sense with more than one slide — a folder can have just one project
    let multiple = slideCount > 1

    let swiper = new Swiper(swiperElement, {
        modules: [Navigation, Pagination, Autoplay],
        //Parent transforms change on every scroll frame. Only watch actual size changes.
        resizeObserver: true,
        lazyPreloadPrevNext: 1,
        loop: multiple,
        snapToSlideEdge: true,
        speed: 400,
        pagination: {
            el: '.swiper-pagination',
            type: "fraction"
        },
        autoplay: multiple && {
            disableOnInteraction: false,
            delay: 2000
        }
    })

    page.addSwiper(swiper)

    if (swiper.autoplay) swiper.autoplay.stop() //Off until the folder is in view (see prepareFolder)

    //Click zones on top of the slides: left half = previous, right half = next.
    //The arrow is a real element following the mouse (CSS cursor images can't be animated
    //or recolored) — tinted from the folder's sticky-fake-container, popping on click
    let zones = document.createElement('div')
    zones.classList.add('slider-nav-zones')
    zones.innerHTML = '<div class="slider-nav-zone slider-nav-zone--prev"></div><div class="slider-nav-zone slider-nav-zone--next"></div>'
    swiperElement.append(zones)

    zones.firstChild.addEventListener('click', () => swiper.slidePrev())
    zones.lastChild.addEventListener('click', () => swiper.slideNext())

    let cursor = document.createElement('div')
    cursor.classList.add('slider-cursor')
    cursor.innerHTML = `
        <svg class="slider-cursor-prev" width="54" height="54" viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M27 0C12.0883 0 0 12.0883 0 27C0 41.9117 12.0883 54 27 54C41.9117 54 54 41.9117 54 27C54 12.0883 41.9117 0 27 0ZM26.9297 26.0352H35V28.0352H26.9297V32.8096L16.9297 27.0352L26.9297 21.2627V26.0352Z" fill="currentColor"/></svg>
        <svg class="slider-cursor-next" width="54" height="54" viewBox="0 0 54 54" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M27 0C41.9117 0 54 12.0883 54 27C54 41.9117 41.9117 54 27 54C12.0883 54 0 41.9117 0 27C0 12.0883 12.0883 0 27 0ZM26.0703 26.0352H18V28.0352H26.0703V32.8096L36.0703 27.0352L26.0703 21.2627V26.0352Z" fill="currentColor"/></svg>
    `
    zones.append(cursor)

    //Tint from this folder's sticky-fake-container background
    let fakeContainer = sliderContainer.closest('.services-sticky-container')?.querySelector('.sticky-fake-container')
    if (fakeContainer) cursor.style.color = getComputedStyle(fakeContainer).backgroundColor

    let prevIcon = cursor.querySelector('.slider-cursor-prev')
    let nextIcon = cursor.querySelector('.slider-cursor-next')
    let moveX = gsap.quickTo(cursor, 'x', { duration: 0.15, ease: 'power2.out' })
    let moveY = gsap.quickTo(cursor, 'y', { duration: 0.15, ease: 'power2.out' })

    //Don't reveal on enter (appears stuck at the edge). Wait until the real cursor has travelled
    //a bit into the zone, then snap the custom cursor onto it (no fly-in) and fade + scale it in
    let cursorRevealed = false
    let enterX = 0, enterY = 0
    const REVEAL_DISTANCE = 40 //px the real cursor must travel inside before the custom one shows

    zones.addEventListener('mouseenter', (e) => {
        enterX = e.clientX
        enterY = e.clientY
        cursorRevealed = false
    })

    zones.addEventListener('mousemove', (e) => {
        let rect = zones.getBoundingClientRect()
        let x = e.clientX - rect.left
        let y = e.clientY - rect.top

        if (!cursorRevealed) {
            if (Math.hypot(e.clientX - enterX, e.clientY - enterY) < REVEAL_DISTANCE) return
            gsap.set(cursor, { x, y }) //snap to the real position — no fly-in
            gsap.fromTo(cursor, { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.3, ease: 'power2.out', overwrite: true })
            cursorRevealed = true
        }

        moveX(x)
        moveY(y)

        let onLeftHalf = x < rect.width / 2
        prevIcon.style.display = onLeftHalf ? 'block' : 'none'
        nextIcon.style.display = onLeftHalf ? 'none' : 'block'
    })

    zones.addEventListener('mouseleave', () => {
        cursorRevealed = false
        gsap.to(cursor, { autoAlpha: 0, duration: 0.2 })
    })

    //Pop on click — snap down, ease back (cubic)
    zones.addEventListener('click', () => {
        gsap.fromTo(cursor, { scale: 0.8 }, { scale: 1, duration: 0.4, ease: 'power2.out', overwrite: 'auto' })
    })

    return swiper
}

//Folder Travel
function pinFolders(page, wrapper, folders, home) {
    let button = document.querySelector('.booking_button')
    let mobile = window.matchMedia(MOBILE_QUERY)
    let pinTop, distance
    let snapPoints = []
    const timeline = gsap.timeline({ paused: true, defaults: { ease: 'none' } })

    function measure() {
        timeline.progress(0, true).clear()
        let viewportHeight = window.innerHeight
        let rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize)
        let tabHeight = parseFloat(getComputedStyle(folders[0]).getPropertyValue('--top-folder-height')) || 0
        pinTop = viewportHeight * PIN_OFFSET + tabHeight * rootSize

        //The footer can translate the button offscreen. Measure its resting edge.
        let buttonTop = button?.offsetHeight
            ? button.getBoundingClientRect().top - (parseFloat(gsap.getProperty(button, 'y')) || 0) - (parseFloat(gsap.getProperty(button, 'yPercent')) || 0) * button.offsetHeight / 100
            : viewportHeight
        let limit = buttonTop - BOOKING_CLEARANCE_REM * rootSize - pinTop
        let isMobile = mobile.matches
        folders.forEach(folder => sizeSlider(folder, isMobile))

        let steps = folders.map(folder => {
            if (home) return { folder, travel: 0 }
            let content = folder.querySelector('.service-content')
            let targets = isMobile ? [...content.children] : [content.querySelector('.service-content-right')]
            let folderTop = folder.getBoundingClientRect().top
            let bottom = Math.max(...targets.map(target =>
                target.getBoundingClientRect().top - folderTop + Math.max(target.offsetHeight, target.scrollHeight)
            ))
            let travel = Math.max(0, bottom - limit)
            return { folder, targets, travel }
        })

        snapPoints.length = 0
        steps.forEach(({ folder, targets, travel }, index) => {
            if (index) {
                timeline.fromTo(folder, { yPercent: 100 }, { yPercent: 0, duration: 1 })
                //Leave the tab visible. Reversing the timeline restores the body before it is exposed.
                let body = folders[index - 1].querySelector('.service-content-wrapper')
                let covered = { opacity: 0 }
                if ('contentVisibility' in body.style) covered.contentVisibility = 'hidden'
                timeline.set(body, covered)
            }
            if (travel) timeline.fromTo(targets, { y: 0 }, { y: -travel, duration: travel / viewportHeight })
            snapPoints.push(timeline.duration())
        })
        let screens = timeline.duration()
        distance = viewportHeight * (isMobile ? screens : Math.max(screens, folders.length * (home ? 1 : 2)))
        if (screens) snapPoints.forEach((point, index) => { snapPoints[index] = point / screens })
    }

    measure()
    let trigger = ScrollTrigger.create({
        trigger: wrapper,
        animation: timeline,
        onRefreshInit: measure,
        invalidateOnRefresh: true,
        start: () => 'top ' + pinTop + 'px',
        end: () => '+=' + Math.max(1, distance),
        scrub: true,
        pin: true,
        refreshPriority: 2
    })
    let removeSnap = home && setupFolderSnap(page, trigger, snapPoints)
    return () => {
        if (removeSnap) removeSnap()
        folders.forEach(folder => sizeSlider(folder, true))
    }
}

function revealFolderContent(folder) {
    let ease = 'power2.out' // cubic
    let tl = gsap.timeline({ paused: true })

    //Masked line reveals — short headline-type elements only (rich body text masks badly with its leading)
    let maskTargets = [
        folder.querySelector('.service-content-name'),
        folder.querySelector('.service-count-number'),
        folder.querySelector('.service-count-label'),
    ].filter(Boolean)

    if (maskTargets.length) {
        let split = new SplitText(maskTargets, { type: 'lines', mask: 'lines', linesClass: 'reveal-line' })
        tl.from(split.lines, {
            yPercent: 100,
            duration: 0.8,
            stagger: 0.05,
            ease
        })
    }

    //Rich body text — line-by-line fade + up, no mask (avoids the leading/clip issues)
    let rich = folder.querySelector('.service-content-rich')
    if (rich) {
        let richSplit = new SplitText(rich, { type: 'lines' })
        tl.from(richSplit.lines, {
            autoAlpha: 0,
            y: 20,
            duration: 0.6,
            stagger: 0.05,
            ease
        }, '<')
    }

    //Slider — slight fade + move up
    let sliderEl = folder.querySelector('.service-content-slider')
    if (sliderEl) {
        tl.from(sliderEl, { autoAlpha: 0, y: 20, duration: 0.6, ease }, '<')
    }

    //Buttons — fade + move up
    let buttons = folder.querySelector('.service-content-buttons')
    if (buttons) {
        tl.from(buttons, { autoAlpha: 0, y: 20, duration: 0.6, ease }, '<0.2')
    }

    //Tags — the finale: fade + move up, staggered, after everything else so it's still playing when the folder lands
    let tags = folder.querySelectorAll('.service-tags-container > *')
    if (tags.length) {
        tl.from(tags, { autoAlpha: 0, y: 20, duration: 0.6, stagger: 0.08, ease }, '>-0.2')
    }

    return tl
}

//Input-driven folder snap. ScrollTrigger's built-in snap fires only once the scroller stops, and Lenis'
//low lerp coasts for a long time — so it snaps late. Instead, step to the next/prev folder on wheel
//intent and drive it through Lenis. `st` is the pin timeline's ScrollTrigger.
function setupFolderSnap(page, st, snapPoints) {
    let lenis = page.lenis
    if (snapPoints.length <= 1 || !lenis) return

    const THRESHOLD = 500 // accumulated wheel delta needed before committing a step (higher = less eager)
    const SNAP_DURATION = 1.2
    const RELEASE_TIME = 0.3 // release the input guard this early so the next folder can be queued before the snap fully settles
    let snapping = false
    let accum = 0
    let snapUnlock
    const snapScroll = (point) => st.start + point * (st.end - st.start)

    let handleWheel = (event) => {
        if (!st.isActive || snapping || window.matchMedia(MOBILE_QUERY).matches) { accum = 0; return }

        accum += event.deltaY
        if (Math.abs(accum) < THRESHOLD) return // ignore small scrolls

        let dir = Math.sign(accum)
        accum = 0

        let next = dir > 0
            ? snapPoints.find(point => point > st.progress + 0.001)
            : [...snapPoints].reverse().find(point => point < st.progress - 0.001)
        if (next === undefined) return

        snapping = true
        lenis.scrollTo(snapScroll(next), {
            duration: SNAP_DURATION,
            lock: true, // no raw-scroll momentum fighting the snap
            onComplete: () => { snapping = false; accum = 0 }
        })

        //Release the input guard partway through — the snap keeps settling, but you can already
        //commit the next folder instead of waiting the full 1.2s (lock:true still prevents momentum fight)
        if (snapUnlock) snapUnlock.kill()
        snapUnlock = gsap.delayedCall(RELEASE_TIME, () => { snapping = false })
    }

    window.addEventListener('wheel', handleWheel, { passive: true })
    return () => {
        window.removeEventListener('wheel', handleWheel)
        snapUnlock?.kill()
    }
}
