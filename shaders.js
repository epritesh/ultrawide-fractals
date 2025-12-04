const VERT_SRC = `
attribute vec2 pos;
void main() {
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
uniform vec2  u_res;
uniform vec2  u_centerM;
uniform float u_zoomM;
uniform vec2  u_centerJ;
uniform float u_zoomJ;
uniform vec2  u_juliaC;
uniform int   u_iter;
uniform int   u_palette;

vec2 mapCoord(vec2 frag, vec2 center, float zoom) {
  float aspect = u_res.x / u_res.y;
  float scale = pow(0.5, zoom);
  vec2 uv = (frag / u_res) * 2.0 - 1.0;
  uv.x *= aspect;
  return center + uv * scale;
}

vec3 cosPalette(float t){
  float r=0.5+0.5*cos(6.28318*(t+0.00));
  float g=0.5+0.5*cos(6.28318*(t+0.33));
  float b=0.5+0.5*cos(6.28318*(t+0.66));
  return vec3(r,g,b);
}
vec3 twilight(float t){
  return mix(vec3(0.05,0.05,0.1), vec3(0.8,0.5,1.0), smoothstep(0.0,1.0,t));
}
vec3 fire(float t){
  return mix(vec3(0.05,0.0,0.0), vec3(1.0,0.8,0.1), pow(t, 0.6));
}
vec3 ice(float t){
  return mix(vec3(0.0,0.05,0.08), vec3(0.6,0.9,1.0), t);
}
vec3 mono(float t){
  return vec3(t);
}

vec3 getPalette(float t) {
  if(u_palette==0) return cosPalette(t);
  if(u_palette==1) return twilight(t);
  if(u_palette==2) return fire(t);
  if(u_palette==3) return ice(t);
  return mono(t);
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  bool left = frag.x < u_res.x * 0.5;

  vec2 c, z;

  if(left){
    c = mapCoord(frag, u_centerM, u_zoomM);
    z = vec2(0.0);
  } else {
    z = mapCoord(frag, u_centerJ, u_zoomJ);
    c = u_juliaC;
  }

  int i;
  float zx=z.x, zy=z.y;
  for(i=0;i<u_iter;i++){
    float x2=zx*zx, y2=zy*zy;
    if(x2+y2>4.0) break;
    zy = 2.0*zx*zy + c.y;
    zx = x2 - y2 + c.x;
  }

  if(i>=u_iter){
    gl_FragColor = vec4(0.0,0.0,0.0,1.0);
    return;
  }

  float nu = float(i) - log2(log(length(vec2(zx,zy)))) + 4.0;
  float t = clamp(nu/float(u_iter), 0.0, 1.0);
  gl_FragColor = vec4(getPalette(t),1.0);
}
`;
