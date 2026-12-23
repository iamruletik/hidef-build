import { gsap } from '../core/gsap'
import { BasePage } from '../core/BasePage'
import { mountServiceFolders } from '../core/serviceFolders'
import { addLineReveal, addItemReveal } from '../core/textReveal'

export class ServicePage extends BasePage {

    constructor(barbaContainer, lenis) {
        super(barbaContainer)
        this.lenis = lenis
        this.mainScreen = barbaContainer.querySelector('.services-main-container')
    }

    setup() {
      this.ctx.add(() => {
        mountServiceFolders(this)

        //Hero reveal built paused now — .from parks everything hidden immediately (behind the cover),
        //then it's played on enter after the preloader/transition lifts (see revealMainScreen, called
        //from revealPageContent in index.js). Cascades top-to-bottom.
        //Headline + headline-text are plain multi-line text → masked line split. The category list
        //items each already clip (overflow:hidden) and carry a counter ::before, so they must NOT be
        //SplitText'd — slide each item's inner up instead (addItemReveal)
        let mainScreenTimeline = gsap.timeline({ paused: true })

        let lineTargets = [
            this.container.querySelector('.services-main-container-headline h1'),
            this.container.querySelector('.services-content-headline-text')
        ].filter(Boolean)
        if (lineTargets.length) addLineReveal(mainScreenTimeline, lineTargets, { position: 0 })

        let categoryItems = this.container.querySelectorAll('.services-headline-category')
        if (categoryItems.length) addItemReveal(mainScreenTimeline, categoryItems, { position: '>-0.4' })

        this.mainScreenReveal = mainScreenTimeline

      })
    }

    //Played once the page is actually visible (after preloader on first load / as the cover lifts on nav)
    revealMainScreen() {
        if (this.mainScreenReveal) this.mainScreenReveal.play()
    }


}
