/** What it is doing outside, which on a school night is none of his business. */
import * as THREE from 'three';

export interface Weather {
  /** 0 = a sunset worth looking at, 1 = a lid. */
  grey: number;
  /** How fast the clouds are getting on with it. */
  wind: number;
  /** Shepherd's delight. */
  red: number;
  sun: number;
  rain?: boolean;
  /** Somebody has started early. */
  fireworks?: boolean;
}

/** Monday to Friday, 11 to 15 October 2004, as Mum would describe it over a fence. */
export const WEEK_WEATHER: readonly Weather[] = [
  { grey: 0, wind: 1, red: 0, sun: 1 },
  { grey: 0.42, wind: 9, red: 0, sun: 0.92 },
  { grey: 1, wind: 3, red: 0, sun: 0, rain: true },
  { grey: 0, wind: 1, red: 1, sun: 1 },
  { grey: 0, wind: 0.6, red: 0.25, sun: 1, fireworks: true },
  // Saturday. It would be, wouldn't it.
  { grey: 0.12, wind: 2, red: 0.1, sun: 1 },
  // Sunday. Nobody has ever remembered what the weather did on one.
  { grey: 0.55, wind: 1.5, red: 0, sun: 0.7 },
];

/** Clouds in front of the sun, coming and going. 0..1. */
export const gust = (timeS: number): number => 0.5 + 0.5 * Math.sin(timeS * 0.31 + Math.sin(timeS * 0.13) * 1.9);

const paneVertex = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const skyVertex = 'varying vec3 vDir; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vDir=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }';
const hash = 'float h(float n){ return fract(sin(n*127.1)*43758.5453); }';

const skyFragment = /* glsl */ `
  uniform float uDusk, uTime, uGrey, uWind, uRed; uniform vec4 uBang; varying vec3 vDir;
  ${hash}
  void main(){
    vec3 dir=normalize(vDir);
    vec2 uv=vec2(0.5+atan(dir.z,dir.x)*0.56,0.335+asin(clamp(dir.y,-1.0,1.0))*0.88);
    vec3 topA=vec3(0.22,0.33,0.62), midA=vec3(1.5,0.72,0.42), lowA=vec3(3.2,1.45,0.45);
    vec3 topB=vec3(0.012,0.018,0.06), midB=vec3(0.07,0.05,0.14), lowB=vec3(0.42,0.13,0.1);
    topA=mix(topA,vec3(0.42,0.2,0.42),uRed); midA=mix(midA,vec3(1.7,0.42,0.26),uRed); lowA=mix(lowA,vec3(3.3,0.95,0.24),uRed);
    float y=uv.y, sy=clamp(y,0.0,1.0);
    vec3 a=mix(lowA,mix(midA,topA,smoothstep(0.34,0.85,sy)),smoothstep(0.14,0.42,sy));
    vec3 b=mix(lowB,mix(midB,topB,smoothstep(0.3,0.75,sy)),smoothstep(0.12,0.36,sy));
    vec3 c=mix(a,b,smoothstep(0.0,1.0,uDusk));
    // long flat clouds, lit from underneath
    float cl=sin(uv.x*9.0+sin(sy*30.0)*0.8+uTime*0.01*uWind)*sin(sy*46.0+uv.x*5.0);
    c+=mix(vec3(0.9,0.3,0.18),vec3(0.05,0.02,0.05),uDusk)*smoothstep(0.35,0.95,cl)*(1.0-smoothstep(0.35,0.75,sy))*(0.7+uRed*0.6);
    // and the other kind
    vec2 q=vec2(uv.x*5.0+uTime*0.016*uWind,sy*11.0);
    float lump=0.5+0.25*(sin(q.x+sin(q.y*1.3)*1.4)+sin(q.x*2.3-q.y*1.7+sin(q.x*1.1)*1.2)*0.6+sin(q.x*5.1+q.y*3.1)*0.25);
    vec3 lid=mix(vec3(0.24,0.29,0.4),vec3(0.66,0.72,0.82),lump)*mix(1.0,0.055,smoothstep(0.0,1.0,uDusk));
    lid*=mix(vec3(1.3,0.82,0.74),vec3(1.0),uGrey);
    float over=smoothstep(1.05-uGrey*1.05,1.35-uGrey*1.34,lump);
    c=mix(c,lid,over*step(0.01,uGrey));
    vec2 sun=(uv-vec2(0.6,0.36-uDusk*0.18))*vec2(1.57,1.0);
    c+=vec3(5.0,2.6,0.9)*(1.0-smoothstep(0.036,0.04,length(sun)))*(1.0-uDusk)*(1.0-over);
    // Two ridges behind the chimneys, the far one lost in the evening haze.
    float x=uv.x;
    float farHill=0.31+0.033*sin(19.0*x)+0.013*sin(44.0*x)+0.005*sin(106.0*x);
    float nearHill=0.27+0.02*sin(27.0*x)+0.009*sin(77.0*x)+0.003*sin(263.0*x);
    vec3 hill=mix(vec3(0.22,0.1,0.19),vec3(0.11,0.15,0.22),uGrey)*(1.0-0.92*uDusk);
    c=mix(c,hill,0.59*(1.0-smoothstep(farHill-0.002,farHill,y)));
    c=mix(c,hill*0.65,0.86*(1.0-smoothstep(nearHill-0.002,nearHill,y)));
    float star=step(0.9975,h(floor(uv.x*150.0)+floor(sy*150.0)*311.0));
    c+=vec3(0.8)*star*smoothstep(0.55,1.0,uDusk)*step(0.45,sy)*(1.0-over);
    // number forty-one, who cannot wait until the fifth of November
    if(uBang.z>=0.0){
      float age=uBang.z; vec2 d=(uv-uBang.xy)*vec2(1.57,1.0); d.y+=age*age*0.018;
      float r=length(d), turn=atan(d.y,d.x)*3.8197+uBang.w, id=floor(turn);
      float ring=0.12*(1.0-exp(-age*3.2))*(0.72+0.28*h(id+uBang.w));
      float off=abs(fract(turn)-0.5)*r*0.262;
      float spark=1.4*smoothstep(0.0062,0.001,length(vec2(r-ring,off)))+0.4*smoothstep(0.0026,0.0004,off)*step(r,ring)*smoothstep(ring*0.35,ring,r);
      vec3 tint=0.5+0.5*cos(uBang.w*2.4+vec3(0.0,2.1,4.2));
      c+=(tint*7.0+1.2)*spark*exp(-age*1.7)+tint*0.25*exp(-age*7.0);
    }
    // sodium streetlamps along the cul-de-sac, warming the mist below the eaves
    float lamp=smoothstep(0.35,1.0,0.5+0.5*sin(uv.x*19.0+1.2))*exp(-max(0.0,y-0.06)*12.0);
    vec3 sodium=vec3(1.1,0.46,0.12)*(0.2+0.8*uDusk)*(0.55+0.65*uGrey);
    c+=sodium*(lamp*0.36+uGrey*0.08*(1.0-smoothstep(0.14,0.55,sy)));
    // the houses behind, one of which contains a boy who is also not tidying
    float id=floor(uv.x*9.0); float fx=fract(uv.x*9.0);
    float eave=0.19+0.035*h(id);
    float roof=eave+0.055*(1.0-abs(fx-0.5)*2.0);
    if(abs(fx-0.73)<0.056) roof=eave+0.072;
    bool aerial=abs(fx-0.27)<0.008&&y<eave+0.088&&y>=roof&&h(id+4.0)>0.45;
    if(y<roof||aerial){
      c=mix(mix(vec3(0.16,0.075,0.07),vec3(0.1,0.105,0.125),uGrey),vec3(0.015,0.013,0.022),uDusk);
      c+=sodium*smoothstep(0.22,0.02,y)*(0.14+0.32*lamp);
      vec2 w=fract(vec2(uv.x*36.0,y*26.0)); float wid=floor(uv.x*36.0)+floor(y*26.0)*17.0;
      float lit=step(h(wid),0.16+uDusk*0.44+uGrey*0.2);
      vec3 paneCol=h(wid+3.0)>0.82?vec3(0.55,0.88,1.35):vec3(1.75,0.96,0.34);
      if(!aerial&&w.x>0.28&&w.x<0.72&&w.y>0.25&&w.y<0.78&&y<eave-0.01&&y>0.03) c=mix(c,paneCol,lit);
      if(y<0.03) c*=mix(0.55,1.0,smoothstep(-0.22,0.03,y));
    }
    gl_FragColor=vec4(c,1.0);
  }
`;

/** Drops that have made up their minds, and drops that have not. */
const rainFragment = /* glsl */ `
  uniform float uDusk, uTime; varying vec2 vUv;
  ${hash}
  float run(float n, float seed){
    float x=vUv.x*n+sin(vUv.y*17.0+seed)*0.12, id=floor(x)+seed, k=h(id);
    float t=uTime*(0.05+0.16*k)+h(id*1.7); t+=0.06*sin(t*21.0);
    float f=1.15-fract(t)*1.3, dx=fract(x)-0.3-0.4*h(id*2.3), dy=vUv.y-f;
    float head=smoothstep(0.17,0.07,length(vec2(dx,dy*n*0.55)));
    float tail=smoothstep(0.09,0.02,abs(dx))*step(0.0,dy)*smoothstep(0.3,0.0,dy)*0.38;
    return (head+tail)*step(0.35,h(id*3.1+floor(t)));
  }
  void main(){
    vec2 g=vUv*vec2(58.0,46.0), cell=floor(g); float k=h(cell.x+cell.y*61.0);
    float life=fract(uTime*0.06+k*7.0);
    float bead=smoothstep(0.3*h(k*9.0)*(1.0-life*0.5)+0.05,0.0,length(fract(g)-0.3-0.4*vec2(h(k*3.0),h(k*5.0))))*step(0.55,k);
    float wet=max(bead*0.7,max(run(23.0,3.0),run(37.0,71.0)*0.8));
    float mist=smoothstep(0.34,0.52,max(abs(vUv.x-0.5),abs(vUv.y-0.5)))*0.16;
    vec3 drop=mix(vec3(1.0,1.08,1.22),vec3(0.45,0.39,0.38),uDusk);
    gl_FragColor=vec4(drop,min(0.75,wet*0.64+mist));
  }
`;

export interface Outside {
  sky: THREE.Mesh;
  /** What is on the glass, if there is anything on the glass. */
  pane: THREE.Mesh | null;
  setDusk(dusk: number): void;
  /** Returns the light of whatever has just gone off, 0..1. */
  tick(timeS: number, dt: number): number;
  onBang?: () => void;
}

export function buildOutside(w: Weather, window: { w: number; h: number }): Outside {
  const uniforms = {
    uDusk: { value: 0 }, uTime: { value: 0 }, uGrey: { value: w.grey }, uWind: { value: w.wind }, uRed: { value: w.red },
    uBang: { value: new THREE.Vector4(0, 0, -1, 0) },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(5.5, 28, 18, Math.PI * 0.5, Math.PI, 0, Math.PI),
    new THREE.ShaderMaterial({ vertexShader: skyVertex, fragmentShader: skyFragment, uniforms, toneMapped: false, side: THREE.DoubleSide }),
  );
  const pane = w.rain ? new THREE.Mesh(new THREE.PlaneGeometry(window.w, window.h), new THREE.ShaderMaterial({
    vertexShader: paneVertex, fragmentShader: rainFragment, uniforms: { uDusk: uniforms.uDusk, uTime: uniforms.uTime }, toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  })) : null;
  const bang = uniforms.uBang.value;
  let next = 3;
  let n = 0;
  const outside: Outside = {
    sky, pane,
    setDusk(dusk) {
      uniforms.uDusk.value = dusk;
    },
    tick(timeS, dt) {
      uniforms.uTime.value = timeS;
      if (!w.fireworks || uniforms.uDusk.value < 0.6) return 0;
      if (bang.z >= 0) bang.z = bang.z > 3 ? -1 : bang.z + dt;
      next -= dt;
      if (next <= 0) {
        n++;
        const chance = (k: number): number => Math.abs(Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1;
        next = n % 3 ? 1.6 + chance(1) * 3 : 9 + chance(2) * 14;
        bang.set(0.36 + chance(3) * 0.3, 0.42 + chance(4) * 0.17, 0, n * 1.37);
        outside.onBang?.();
      }
      return bang.z >= 0 ? Math.exp(-bang.z * 5) : 0;
    },
  };
  return outside;
}
