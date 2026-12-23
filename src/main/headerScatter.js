import * as THREE from 'three'
import { vertexShaderSource } from './discoShaders'

const HEADER_RESOLUTION = 0.5

//Render the light pattern separately so the ball keeps its original resolution.
export class HeaderScatter {
    constructor(geometry, shader) {
        this.scene = new THREE.Scene()
        this.viewSize = new THREE.Vector2()
        this.target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
        let { width, height } = geometry.parameters
        this.camera = new THREE.OrthographicCamera(-width / 2, width / 2, height / 2, -height / 2, 0, 2)
        this.camera.position.z = 1
        this.geometry = geometry

        let source = shader.clone()
        source.uniforms = shader.uniforms
        source.transparent = false
        source.blending = THREE.NoBlending
        this.scene.add(new THREE.Mesh(geometry, source))

        this.material = new THREE.ShaderMaterial({
            uniforms: { pattern: { value: this.target.texture } },
            vertexShader: vertexShaderSource,
            fragmentShader: `
                uniform sampler2D pattern;
                varying vec2 vUv;
                void main() {
                    gl_FragColor = texture2D(pattern, vUv);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        })
    }

    render(renderer, camera, scene) {
        let { width, height } = this.geometry.parameters
        camera.getViewSize(camera.position.z - scene.position.z, this.viewSize)
        let pixelsPerUnit = renderer.domElement.height / this.viewSize.y * HEADER_RESOLUTION
        let planeHeight = height * scene.scale.y
        let targetWidth = Math.ceil(width * scene.scale.x * pixelsPerUnit)
        let targetHeight = Math.ceil(planeHeight * pixelsPerUnit)
        let target = this.target
        if (target.width !== targetWidth || target.height !== targetHeight) {
            target.setSize(targetWidth, targetHeight)
        }

        //The top of the header plane is outside the camera. Include a row for linear filtering.
        let visibleHeight = this.viewSize.y / 2 + camera.position.y - scene.position.y + planeHeight / 2
        let rows = Math.ceil(visibleHeight / planeHeight * targetHeight) + 1
        target.scissorTest = true
        target.scissor.set(0, 0, targetWidth, THREE.MathUtils.clamp(rows, 0, targetHeight))
        let previousTarget = renderer.getRenderTarget()
        try {
            renderer.setRenderTarget(target)
            renderer.render(this.scene, this.camera)
        } finally {
            renderer.setRenderTarget(previousTarget)
        }
    }
}
