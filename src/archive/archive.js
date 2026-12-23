import { gsap } from '../core/gsap'
import { BasePage } from '../core/BasePage'
import { addLineReveal } from '../core/textReveal'

//Main Screen Reveal
const FADE_DURATION = 0.6
const FADE_STAGGER = 0.08
const FADE_EASE = 'power2.out'
const LIST_POSITION = '>-0.4'

export class ArchivePage extends BasePage {

    constructor(barbaContainer) {
        super(barbaContainer)
        this.projectsArray = barbaContainer.querySelectorAll('.project-content')
        this.dummyBox = barbaContainer.querySelector('.projects-dummy')
        this.dummyDesign = barbaContainer.querySelector('#design-dummy')
        this.listElement = barbaContainer.querySelector('.archive-content-projects-list')
        this.projectsData = []
        this.allCategoriesData = []
        this.allCategoriesDataID = []
        this.allCategoriesDiv = []

        this.headline = barbaContainer.querySelector('.archive-content-headline-header > *')
        this.description = barbaContainer.querySelector('.template-content-description > div:not([class])')
        this.listFadeTargets = []
        this.mainScreenRevealed = false
    }


    setup(barbaContainer) {

        this.dummyDesign.remove()

        this.projectsArray.forEach((project) => {

            let categories = project.querySelectorAll('.project-category')
            let categoriesData = []

            categories.forEach((category) => {
                categoriesData.push(category.innerText)
            })

            let categoriesID = project.querySelectorAll('.project-category-id')
            let categoriesDataID = []

            categoriesID.forEach((id) => {
                categoriesDataID.push(id.innerText)
            })


            let data = {
                name: project.querySelector('.project-name').innerText,
                date: project.querySelector('.project-date').innerText,
                link: project.querySelector('a').href,
                category: categoriesData,
                categoryId: categoriesDataID
            }


            //Pushing Data into Array
            this.projectsData.push(data)

            //Collect all category names without duplicates
            this.allCategoriesData = [...new Set([...this.allCategoriesData, ...categoriesData])]
            this.allCategoriesDataID = [...new Set([...this.allCategoriesDataID, ...categoriesDataID])]
        })

        

        let count = 0
        //Creating Categories Headlines
        this.allCategoriesData.forEach((category) => {

            let categoryDiv = document.createElement("div")
            categoryDiv.classList.add("archive-content-projects-list-category")
            categoryDiv.id = this.allCategoriesDataID[count]

            let categoryNameDiv = document.createElement("div")
            categoryNameDiv.classList.add("archive-content-projects-list-category-name")
            categoryNameDiv.innerText = category
            categoryDiv.append(categoryNameDiv)

            let categoryContentDiv = document.createElement("div")
            categoryContentDiv.classList.add("archive-content-projects-list-content")
            categoryDiv.append(categoryContentDiv)

            this.listElement.append(categoryDiv)
            count++
        })

        

        this.projectsData.forEach((project) => {

            project.categoryId.forEach((item) => {


                let projectDiv = document.createElement("div")
                projectDiv.classList.add("archive-content-projects-list-item")

                projectDiv.innerHTML = `
                                        <a href="` + project.link + `" class="archive-content-projects-list-item-link"></a>
                                        <div class="archive-content-projects-list-item-top"></div>
                                        <div class="archive-content-projects-list-item-bottom">
                                        <div class="archive-content-projects-list-item-bottom-name">` + project.name + `</div>
                                        <div class="archive-content-projects-list-item-bottom-year">` + project.date.slice(-4) + `</div>
                                        <div class="archive-content-projects-list-item-bottom-back"></div>
                                        <div class="archive-content-projects-list-item-bottom-file"></div>
                                        <div class="archive-content-projects-list-item-bottom-file _2"></div>
                                        </div>
                                    `

                let categoryDiv = this.listElement.querySelector(`[id="${item}"]`)
                let contentDiv = categoryDiv.querySelector('.archive-content-projects-list-content')

                contentDiv.append(projectDiv)
            })

        })

        //Category names (not the categories — they contain the items, fades would stack) + items, in DOM order
        this.listFadeTargets = [...this.listElement.querySelectorAll(
            '.archive-content-projects-list-category-name, .archive-content-projects-list-item'
        )]

        //Hide now; the split waits for revealMainScreen() so lines measure the settled layout
        let hiddenTargets = [this.headline, this.description, ...this.listFadeTargets].filter(Boolean)
        this.ctx.add(() => gsap.set(hiddenTargets, { autoAlpha: 0 }))

    }

    //Played once the page is actually visible (after preloader on first load / as the cover lifts on nav)
    revealMainScreen() {
        if (this.mainScreenRevealed) return
        this.mainScreenRevealed = true

        this.ctx.add(() => {
            let mainScreenTimeline = gsap.timeline({ paused: true })

            if (this.headline) {
                gsap.set(this.headline, { autoAlpha: 1 })
                //line-height .8 — reveal-line padding keeps the glyphs from clipping against the mask
                addLineReveal(mainScreenTimeline, this.headline, { position: 0, linesClass: 'reveal-line' })
            }

            if (this.description) {
                gsap.set(this.description, { autoAlpha: 1 })
                if (window.matchMedia('(max-width: 991px)').matches) {
                    this.description.querySelectorAll('br').forEach(lineBreak => lineBreak.replaceWith(' '))
                }
                let descriptionSplit = addLineReveal(mainScreenTimeline, this.description, { position: 0 })
                mainScreenTimeline.call(() => descriptionSplit.revert())
            }

            if (this.listFadeTargets.length) {
                mainScreenTimeline.to(this.listFadeTargets, {
                    autoAlpha: 1,
                    duration: FADE_DURATION,
                    ease: FADE_EASE,
                    stagger: FADE_STAGGER
                }, LIST_POSITION)
            }

            mainScreenTimeline.play()
        })
    }


}