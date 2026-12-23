import { gsap, ScrollTrigger, SplitText } from '../core/gsap'
import { BasePage } from '../core/BasePage'

const INSTAGRAM_BASE_URL = 'https://www.instagram.com/'

//Text Reveal
const LINE_OFFSET_PERCENT = 140
const TEXT_REVEAL_START = 'top 60%'
const FADE_DURATION = 0.6
const FADE_STAGGER = 0.08
const FADE_EASE = 'power2.out'
const HERO_SERVICES_POSITION = '>-0.4'
const CREDITS_STAGGER = 0.02

//Masked line reveals below the fold — each block gets its own trigger
const SCROLL_LINE_SELECTORS = [
  '.project-additional-description > div:not([class])',
  '.project-concept-description > div:not([class])',
  '.project-live-content-description-header > *',
  '.project-live-content-description-text > div:not([class])',
  '.project-summary-content-headline > *',
  '.project-summary-content-description > div:not([class])'
]

//Grid Item Reveal
const REVEAL_OFFSET_REM = 8
const REVEAL_DURATION = 1
const REVEAL_EASE = 'power3.out'
const REVEAL_STAGGER = 0.1
const REVEAL_START = 'top bottom'

export class ProjectPage extends BasePage {

  constructor(barbaContainer) {
    super(barbaContainer)
    this.progressBarElement = this.container.querySelector('.project-progress-bar')
    this.progressBarNumber = this.container.querySelector('.project-progress-bar-number')
    this.projectSummaryTeamContainer = this.container.querySelector('.project-summary-team')
    this.progressBar = this.container.querySelector('.project-progress-wrapper')
    this.projectWrapper = this.container.querySelector('.project-wrapper')
    this.selector = '.project-image-content-grid-item-container'

    //First screen — revealed by revealMainScreen() once the cover lifts
    this.heroHeadline = this.container.querySelector('.project-about-content-headline-wrapper > *')
    this.heroDescription = this.container.querySelector('.project-about-content-bottom-description > div:not([class])')
    this.heroLabel = this.container.querySelector('.project-about-content-bottom-description .roster-list-table-header-item')
    this.heroServiceNames = [...this.container.querySelectorAll('.project-about-content-services-item-name')]
    this.heroLineTargets = [this.heroHeadline, this.heroDescription].filter(Boolean)
    this.heroFadeTargets = [this.heroLabel, ...this.heroServiceNames].filter(Boolean)
    this.mainScreenRevealed = false

    this.scrollLineTargets = SCROLL_LINE_SELECTORS
      .map((selector) => this.container.querySelector(selector))
      .filter(Boolean)

    //Labels owned by the hero and credits timelines are excluded here
    this.sectionLabels = [...this.container.querySelectorAll('.roster-list-table-header-item')]
      .filter((label) => label !== this.heroLabel && !label.closest('.project-summary-label'))
  }

  setup() {
    this.ctx.add(() => {

      if (this.progressBar && this.progressBarElement && this.projectWrapper) {
        this.progressBarNumber?.remove()
        gsap.fromTo(this.progressBarElement, { xPercent: -100, x: 0 }, {
          xPercent: 0, ease: 'none',
          scrollTrigger: {
            trigger: this.projectWrapper, start: 'top top', end: 'bottom bottom', scrub: true
          }
        })
        gsap.to(this.progressBar, {
          autoAlpha: 0, duration: 0.25,
          scrollTrigger: {
            trigger: this.projectWrapper, start: 'bottom bottom', toggleActions: 'play none none reverse'
          }
        })
      }

      this.restyleCredits(this.projectSummaryTeamContainer)

      this.setupLiveImage()
      this.runAltTextLogic()

      this.revealGridItems()

      //Hide hero text now; the split waits for revealMainScreen() so lines measure the settled layout
      gsap.set([...this.heroLineTargets, ...this.heroFadeTargets], { autoAlpha: 0 })

      this.setupScrollLineReveals()
      this.setupSectionLabelReveals()
      this.setupCreditsReveal()

    })
  }

  setupLiveImage() {
    let image = this.container.querySelector('.project-live-content-image-item')
    if (!image) return

    let setHalfHeightRatio = () => {
      if (!image.naturalWidth || !image.naturalHeight) return
      image.style.setProperty('--live-image-ratio', `${image.naturalWidth} / ${image.naturalHeight / 2}`)
    }

    if (image.complete) setHalfHeightRatio()
    else this.addListener(image, 'load', () => {
      setHalfHeightRatio()
      if (window.matchMedia('(max-width: 991px)').matches) ScrollTrigger.refresh(true)
    }, { once: true })
  }

  addProjectLines(timeline, targets) {
    let split = new SplitText(targets, {
      type: 'lines', mask: 'lines', linesClass: 'project-reveal-line'
    })
    timeline.from(split.lines, {
      yPercent: LINE_OFFSET_PERCENT,
      duration: 0.8,
      stagger: 0.05,
      ease: 'power2.out',
      onComplete: () => split.revert()
    }, 0)
  }

  //Played once the page is actually visible (after preloader on first load / as the cover lifts on nav)
  revealMainScreen() {
    if (this.mainScreenRevealed) return
    this.mainScreenRevealed = true

    this.ctx.add(() => {
      let mainScreenTimeline = gsap.timeline({ paused: true })

      gsap.set(this.heroLineTargets, { autoAlpha: 1 })
      if (this.heroLineTargets.length) this.addProjectLines(mainScreenTimeline, this.heroLineTargets)

      if (this.heroLabel) {
        mainScreenTimeline.to(this.heroLabel, { autoAlpha: 1, duration: FADE_DURATION, ease: FADE_EASE }, 0)
      }

      if (this.heroServiceNames.length) {
        mainScreenTimeline.to(this.heroServiceNames, {
          autoAlpha: 1,
          duration: FADE_DURATION,
          ease: FADE_EASE,
          stagger: FADE_STAGGER
        }, HERO_SERVICES_POSITION)
      }

      mainScreenTimeline.play()
    })
  }

  //Split lazily on enter — measuring lines against the settled layout and loaded fonts
  setupScrollLineReveals() {
    if (!this.scrollLineTargets.length) return

    gsap.set(this.scrollLineTargets, { autoAlpha: 0 })

    this.scrollLineTargets.forEach((target) => {
      ScrollTrigger.create({
        trigger: target,
        start: TEXT_REVEAL_START,
        once: true,
        //onEnter runs outside setup()'s ctx.add window — wrap so destroy() reverts the split too
        onEnter: () => this.ctx.add(() => {
          let lineTimeline = gsap.timeline()
          gsap.set(target, { autoAlpha: 1 })
          this.addProjectLines(lineTimeline, target)
        })
      })
    })
  }

  setupSectionLabelReveals() {
    if (!this.sectionLabels.length) return

    gsap.set(this.sectionLabels, { autoAlpha: 0 })

    this.sectionLabels.forEach((label) => {
      gsap.to(label, {
        autoAlpha: 1,
        duration: FADE_DURATION,
        ease: FADE_EASE,
        scrollTrigger: {
          trigger: label,
          start: TEXT_REVEAL_START,
          once: true
        }
      })
    })
  }

  //Runs after restyleCredits() — targets the rebuilt rows, in DOM order
  setupCreditsReveal() {
    if (!this.projectSummaryTeamContainer) return

    let creditElements = [...this.projectSummaryTeamContainer.querySelectorAll(
      '.project-summary-label .roster-list-table-header-item, .credits-category, .credits-handles-group > *'
    )]
    if (!creditElements.length) return

    gsap.set(creditElements, { autoAlpha: 0 })

    gsap.to(creditElements, {
      autoAlpha: 1,
      duration: FADE_DURATION,
      ease: FADE_EASE,
      stagger: CREDITS_STAGGER,
      scrollTrigger: {
        trigger: this.projectSummaryTeamContainer,
        start: TEXT_REVEAL_START,
        once: true
      }
    })
  }

  restyleCredits(richtextSelector) {

    //console.log(richtextSelector)


    const richTextContainer = richtextSelector.querySelector('.w-richtext');
    if (!richTextContainer) return;

    richTextContainer.classList.remove('w-richtext')

    const paragraphs = richTextContainer.querySelectorAll('p');
    const creditsData = [];

    paragraphs.forEach(p => {
      const rawHTML = p.innerHTML.trim();

      // Skip empty paragraphs or trailing spacer nodes
      if (!rawHTML || rawHTML === '&zwj;' || rawHTML === '<br>') return;

      // Split at the first colon to extract the Category
      const colonIndex = rawHTML.indexOf(':');
      if (colonIndex === -1) return;

      const category = rawHTML.substring(0, colonIndex).replace(/&amp;/g, '&').trim();
      const handlesHTML = rawHTML.substring(colonIndex + 1).trim();

      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = handlesHTML;

      const handlesArray = [];

      // Loop through text nodes and link elements chronologically
      let collectHandles = (nodes) => {
        nodes.forEach(node => {

          // CONDITION 1: It's an explicit link element from Webflow
          if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'A') {
            const text = node.textContent.trim().replace(/,$/, '').trim();
            if (text) {
              handlesArray.push({
                text: text,
                url: node.getAttribute('href'),
                isLink: true,
                isFallback: false
              });
            }
          }

          // CONDITION 2: Formatting wrapper (strong, em, span...) — dig into its children
          else if (node.nodeType === Node.ELEMENT_NODE) {
            collectHandles(node.childNodes);
          }

          // CONDITION 3: It's raw plain text string — fall back to Instagram
          else if (node.nodeType === Node.TEXT_NODE) {
            // Split elements separated by commas or structural spaces
            const rawTokens = node.textContent.split(/[\s,]+/);
            rawTokens.forEach(token => {
              const cleanToken = token.trim();
              // Keep it only if it's a valid handle token
              if (cleanToken && cleanToken.startsWith('@') && cleanToken.length > 1) {
                handlesArray.push({
                  text: cleanToken,
                  url: INSTAGRAM_BASE_URL + cleanToken.slice(1) + '/',
                  isLink: true,
                  isFallback: true
                });
              }
            });
          }
        });
      };

      collectHandles(tempDiv.childNodes);

      if (handlesArray.length > 0) {
        creditsData.push({ category, handles: handlesArray });
      }
    });

    // Clear old Webflow content
    richTextContainer.innerHTML = '';

    // Rebuild the DOM using semantic elements
    creditsData.forEach(item => {
      const row = document.createElement('div');
      row.classList.add('credits-row');

      const catEl = document.createElement('div');
      catEl.classList.add('credits-category');
      catEl.textContent = item.category;
      row.appendChild(catEl);

      const handlesGroup = document.createElement('div');
      handlesGroup.classList.add('credits-handles-group');

      item.handles.forEach(handle => {
        let handleElement;

        if (handle.isLink) {
          // Render true HTML link nodes for active anchors
          handleElement = document.createElement('a');
          handleElement.setAttribute('href', handle.url);
          handleElement.setAttribute('target', '_blank');
          handleElement.setAttribute('rel', 'noopener');
          handleElement.classList.add('credit-handle-link');
          if (handle.isFallback) handleElement.classList.add('credit-handle-link--instagram');
        } else {
          // Render flat span nodes for unclickable text
          handleElement = document.createElement('span');
          handleElement.classList.add('credit-handle-text');
        }

        handleElement.textContent = handle.text;
        handlesGroup.appendChild(handleElement);
      });

      row.appendChild(handlesGroup);
      richTextContainer.appendChild(row);
    });
  }

  runAltTextLogic() {
    const containers = this.container.querySelectorAll(this.selector)

    containers.forEach((item) => {
      let image = item.querySelector('img')
      let altContainer = item.querySelector('.project-image-content-grid-item-alt')
      if (!image || !altContainer) return

      let alt = altContainer.querySelector('div')
      if (!alt) return

      // Only run if we haven't processed this item yet
      if (image.alt && image.alt.trim().length > 0 && !item.dataset.altProcessed) {
        altContainer.classList.remove('w-condition-invisible')
        alt.innerHTML = image.alt
        item.dataset.altProcessed = "true" // Mark as done
      }
    })
  }

  getRevealOffset() {
    let rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    return REVEAL_OFFSET_REM * rootFontSize
  }

  revealGridItems() {
    const containers = this.container.querySelectorAll(this.selector)
    if (!containers.length) return

    gsap.set(containers, { y: this.getRevealOffset(), opacity: 0 })

    ScrollTrigger.batch(containers, {
      start: REVEAL_START,
      once: true,
      onEnter: (batch) => gsap.to(batch, {
        y: 0,
        opacity: 1,
        duration: REVEAL_DURATION,
        ease: REVEAL_EASE,
        stagger: REVEAL_STAGGER
      })
    })
  }

}



