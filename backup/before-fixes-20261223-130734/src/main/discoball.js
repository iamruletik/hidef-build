import posterUrl from '../glb/disco.webp'
import { gsap } from '../core/gsap'
import { vertexShaderSource, scatterFragmentShaderSource } from './discoShaders'
import { HeaderScatter } from './headerScatter'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

//Scatter shader convergence point, quad-local uv space: x/y both range roughly -1..1, (0,0) is
//dead center of the plane. Positive y = up, positive x = right. Tweak these two to move it
const SCATTER_BALL_X = 0.0
const SCATTER_BALL_Y = 0.5
const HEADER_Y = 1.8
const HEADER_Z = -3.5
const MOBILE_QUERY = '(max-width: 991px)'
//At header depth the desktop camera sees up to y=1.41. The light plane extends 1 unit below its center.
const OFFSCREEN_Y = 2.5
const LOAD_TIMEOUT_MS = 5000
const LOAD_ATTEMPTS = 2
const HEADER_FPS = 30
const FULL_FPS = 60
const FRAME_TOLERANCE_MS = 1
const ROTATION_PER_SECOND = 0.2
const MAX_ROTATION_STEP_SECONDS = 1 / HEADER_FPS

export class Disco {
    constructor() {
        this.mobile = window.matchMedia(MOBILE_QUERY)
        this.scene = new THREE.Scene()
        this.container = document.querySelector('.disco-container')
        this.camera = new THREE.PerspectiveCamera(20, window.innerWidth / window.innerHeight, 0.1, 100)
        this.camera.position.z = 4.5
        this.model = null
        this.syncVisibility = () => this.updatePoster()
        this.plane = new THREE.Group()
        this.shaderMaterial = new THREE.ShaderMaterial({
            uniforms: {
                //Scatter shader uniforms (see createShaderPlane) — uBall is the convergence point in uv space
                uTime: { value: 0.0 },
                uRes: { value: new THREE.Vector2(3, 2) }, //plane aspect, not screen — see resize()
                uBall: { value: new THREE.Vector2(SCATTER_BALL_X, SCATTER_BALL_Y) }
            }
        })
    }


    async load(modelUrl) {
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
        let matcap
        for (let attempt = 1; attempt <= LOAD_ATTEMPTS; attempt++) {
            try {
                let assets = await this.loadAssets(modelUrl)
                this.model = assets[0].scene
                matcap = assets[1]
                matcap.colorSpace = THREE.SRGBColorSpace
                break
            } catch (error) {
                if (attempt === LOAD_ATTEMPTS) {
                    this.renderer.dispose()
                    this.renderer = null
                    throw error
                }
            }
        }

        let mirror = new THREE.MeshMatcapMaterial({ matcap, toneMapped: false })
        let holder = new THREE.MeshMatcapMaterial({
            matcap, color: new THREE.Color().setScalar(0.35), toneMapped: false
        })

        this.model.children[0].material = holder
        this.model.children[1].material = mirror
        this.model.children[2].material = mirror

        this.scene.add(this.model, this.plane)
        this.createShaderPlane()
        this.setupScene()
        let canvas = this.renderer.domElement
        canvas.addEventListener('webglcontextlost', () => {
            this.contextLost = true
            this.syncVisibility()
            this.showPoster()
        })
        canvas.addEventListener('webglcontextrestored', () => {
            this.contextLost = false
            this.resizePending = true
            this.syncVisibility()
        })
        this.run(this.model)
    }

    async loadAssets(modelUrl) {
        let controller = new AbortController()
        let loader = new GLTFLoader()
        let fetchBuffer = async url => {
            let response = await fetch(url, { signal: controller.signal })
            if (!response.ok) throw new Error('Disco asset HTTP ' + response.status)
            return response.arrayBuffer()
        }
        let timeout
        try {
            let deadline = new Promise((_, reject) => {
                timeout = setTimeout(() => reject(new Error('Disco loading timed out')), LOAD_TIMEOUT_MS)
            })
            return await Promise.race([
                Promise.all([
                    fetchBuffer(modelUrl).then(data => loader.parseAsync(data, '')),
                    new THREE.TextureLoader().loadAsync(new URL('../../textures/matcap.png', import.meta.url).href)
                ]),
                deadline
            ])
        } finally {
            clearTimeout(timeout)
            controller.abort()
        }
    }

    showPoster() {
        if (!this.container || this.poster) return
        this.poster = new Image()
        this.poster.alt = ''
        this.poster.style.cssText = 'position:absolute;left:50%;max-width:none;pointer-events:none;transform:translate(-50%,-74.04%)'
        let poster = this.poster
        poster.onerror = () => poster.remove()
        this.poster.src = posterUrl
        this.container.appendChild(this.poster)
        this.posterObserver = new ResizeObserver(() => this.updatePoster())
        this.posterObserver.observe(this.container)
        this.updatePoster()
    }

    updatePoster() {
        if (!this.poster) return
        let mobile = this.mobile.matches
        let { y, z } = this.scene.position
        let pixelsPerUnit = this.container.clientHeight / this.camera.getViewSize(4.5 - z, new THREE.Vector2()).y
        this.poster.style.width = pixelsPerUnit * 1.04 * (mobile ? 0.6 : 1) + 'px'
        this.poster.style.top = this.container.clientHeight / 2 - (y - (mobile ? 0.2 : 0)) * pixelsPerUnit + 'px'
    }

    setupScene() {
        this.camera.position.set(0, 0, 4.5)
        this.camera.lookAt(0, 0, 0)

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1))
        this.resize()
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping
        this.renderer.toneMappingExposure = 1.2
        this.renderer.setClearColor(0x000000, 0)
        this.container.appendChild(this.renderer.domElement)


        //Changing the drawing buffer clears it. Resize only on a frame we actually draw.
        this.resizeObserver = new ResizeObserver(() => { this.resizePending = true })
        this.resizeObserver.observe(this.container)

        //≤991: shrink the whole disco to 0.7. scene.scale multiplies every child, so the plane's
        //animated header/menu scales (1, 1.8) come out at 0.7 / 1.26 automatically — no need to
        //edit each animation. Reverts to full above 991; live on resize/rotation.
        gsap.matchMedia().add(MOBILE_QUERY, () => {
            this.scene.scale.setScalar(0.6)
            //Center the disco vertically on mobile — it sits high, so pan the camera UP (position +
            //target together = pure vertical pan) which drops the ball toward the middle of the
            //viewport. Survives the scene.position anims. Tune the 0.5 to taste.
            this.camera.position.y = 0.2
            this.camera.lookAt(0, 0.2, 0)
            return () => {
                this.scene.scale.setScalar(1)
                this.camera.position.y = 0
                this.camera.lookAt(0, 0, 0)
            }
        })

        return this.camera
    }

    //Single source of truth for canvas sizing — camera aspect, renderer size, AND the shader's aspect
    //uniforms (uRes was set once in the constructor and never updated, so the scatter pattern kept a
    //stale aspect). Called on every viewport change + once after setup.
    resize() {
        let w = this.container.clientWidth
        let h = this.container.clientHeight
        if (!w || !h || (w === this.renderWidth && h === this.renderHeight)) return
        this.renderWidth = w
        this.renderHeight = h
        this.camera.aspect = w / h
        this.camera.updateProjectionMatrix()
        //Keep the buffer stable while Safari animates its toolbar.
        let mobileSafari = document.documentElement.classList.contains('is-safari') && this.mobile.matches
        if (!mobileSafari || this.bufferWidth !== w) {
            this.renderer.setSize(w, h, false)
            this.bufferWidth = w
        }
        this.renderer.domElement.style.width = '100%'
        this.renderer.domElement.style.height = '100%'
        //Aspect for the scatter pattern = the PLANE's own 3:2 (see PlaneGeometry(3,2)), not the viewport.
        //vUv is quad-local so the pattern is baked into the plane; correcting by screen res only looked
        //right on desktop because screen≈plane aspect, and squished on portrait mobile. Plane-locked = stable.
        this.shaderMaterial.uniforms.uRes.value.set(3, 2)
    }

    run(model) {
        let previousTime
        let nextFrame = 0
        let lastRate
        let uniforms = this.shaderMaterial.uniforms

        let render = (time) => {
            let inHeader = this.scene.position.z === HEADER_Z && this.scene.position.y === HEADER_Y && this.plane.scale.x === 1
            if (this.mobile.matches) {
                let rate = inHeader ? HEADER_FPS : FULL_FPS
                if (rate !== lastRate) nextFrame = time
                if (time + FRAME_TOLERANCE_MS < nextFrame) return

                lastRate = rate
                let interval = 1000 / rate
                nextFrame = (time - nextFrame >= interval ? time : nextFrame) + interval
            } else {
                lastRate = undefined
            }

            if (this.resizePending) {
                this.resizePending = false
                this.resize()
            }
            let seconds = previousTime === undefined ? 0 : (time - previousTime) / 1000
            previousTime = time
            if (model) model.rotation.y += ROTATION_PER_SECOND * Math.min(seconds, MAX_ROTATION_STEP_SECONDS)
            uniforms.uTime.value += seconds
            if (inHeader) {
                this.headerScatter.render(this.renderer, this.camera, this.scene)
            }
            this.planeMesh.material = inHeader ? this.headerScatter.material : this.shaderMaterial
            this.renderer.render(this.scene, this.camera)
            if (this.poster && !this.contextLost) {
                this.posterObserver.disconnect()
                this.poster.remove()
                this.poster = null
            }
        }

        let rendering
        this.syncVisibility = () => {
            let offscreen = this.mobile.matches && this.scene.position.y >= OFFSCREEN_Y
            if (this.contextLost) this.updatePoster()
            let visible = !document.hidden && !offscreen && !this.contextLost
            if (rendering === visible) return
            rendering = visible
            previousTime = undefined
            nextFrame = 0
            this.renderer.setAnimationLoop(visible ? render : null)
            if (offscreen && !document.hidden && !this.contextLost) this.renderer.clear()
        }

        document.addEventListener('visibilitychange', this.syncVisibility)
        this.syncVisibility()
    }

    createShaderPlane() {

        this.shaderMaterial.vertexShader = vertexShaderSource
        this.shaderMaterial.fragmentShader = scatterFragmentShaderSource
        this.shaderMaterial.transparent = true
        this.shaderMaterial.blending = THREE.AdditiveBlending
        this.shaderMaterial.depthWrite = false

        let planeGeometry = new THREE.PlaneGeometry(3, 2)
        this.planeMesh = new THREE.Mesh(planeGeometry, this.shaderMaterial)
        this.plane.add(this.planeMesh)
        this.headerScatter = new HeaderScatter(planeGeometry, this.shaderMaterial)
    }

    scrollHomeAnimation(onComplete) {

        //Animate scene back to the main-page initial state, then attach the scrub
        let intro = gsap.timeline({
            onComplete: () => {
                this.createHomeScrub()
                if (onComplete) onComplete()
            }
        })

        intro.to(this.scene.position, {
            onUpdate: () => this.syncVisibility?.(),
            y: 0,
            z: 0,
            ease: 'power3.inOut',
            duration: 1
        })

        intro.to(this.plane.scale, {
            x: 1, y: 1, z: 1,
            ease: 'power3.inOut',
            duration: 1
        }, "<")
    }

    createHomeScrub() {

        let home = gsap.timeline({
            id: 'homeScrolltrigger',
            scrollTrigger: {
                id: "homeScrolltrigger",
                trigger: this.container,
                start: 'bottom bottom',
                end: 'bottom top',
                scrub: 1,
                invalidateOnRefresh: true,
                onRefresh: () => this.syncVisibility?.()
            }
        })

        home.fromTo(this.scene.position, {
            y: 0,
            z: 0
        }, {
            onUpdate: () => this.syncVisibility?.(),
            y: () => this.mobile.matches ? OFFSCREEN_Y : HEADER_Y,
            z: HEADER_Z
        })

    }

    destroyHomeAnimation() {
        let timeline = gsap.getById('homeScrolltrigger')
        //timeline.revert()
        if (timeline) timeline.kill()
        return this.animateToHeader()
    }

    animateToHeader() {
        let tl = gsap.timeline()
        //Stored so callers (e.g. index.js's leave() when already leaving main) can hook onto THIS
        //specific run instead of starting a second, concurrent one on the same properties
        this.headerTimeline = tl
        tl.to(this.scene.position, {
            onUpdate: () => this.syncVisibility?.(),
            y: HEADER_Y,
            z: HEADER_Z,
            ease: 'expo.inOut',
            duration: 0.7
        })
        tl.to(this.plane.scale, {
            y: 1,
            x: 1,
            z: 1,
            ease: 'expo.inOut',
            duration: 0.7
        }, "<")
        /*tl.to(this.plane.position, {
            y: 0.3,
            ease: 'expo.inOut',
            duration: 0.7
        }, "<")*/

        return tl
    }

    animateToMenu(timeline) {
        timeline.clear()
        timeline.to(this.scene.position, {
            onUpdate: () => this.syncVisibility?.(),
            //≤991: sit the menu pose a bit higher than desktop
            y: this.mobile.matches ? 0.8 : 0.5,
            z: -2,
            ease: 'expo.inOut',
            duration: 1
        })
        timeline.to(this.plane.scale, {
            y: 1.8,
            x: 1.8,
            z: 1.8,
            ease: 'expo.inOut',
            duration: 1
        }, "<")
        /*timeline.to(this.plane.position, {
            y: 0,
            ease: 'expo.inOut',
            duration: 1
        }, "<")*/
    }

    revertMenuAnimation(timeline) {
        timeline.reverse()
    }

    setToHeader() {
        let tl = gsap.timeline()
        tl.set(this.scene.position, {
            onUpdate: () => this.syncVisibility?.(),
            y: HEADER_Y,
            z: HEADER_Z
        })
        /*tl.set(this.plane.position, {
            y: 0.3
        }, "<")
        tl.set(this.plane.scale, {
            y: 1,
            x: 1,
            z: 1
        }, "<")*/
    }

}
