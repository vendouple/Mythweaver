import type { Place } from "./realmGeometry";
import type { ThemeKey } from "./themeVisuals";

// Stage units are measured from the centre of the harbour. Each builder
// places independent pieces, including the smallest lights and rigging.
export function buildLandmarks(key: ThemeKey, put: Place, rand: () => number) {
  const ink = "#13172b", slate = "#283051", brass = "#dc9952", warm = "#ffbb54";
  const stone = "#a7938a", red = "#c63642", blue = "#4eeaff", pale = "#ffe9b4";
  const gothic = key === "gothic" || key === "horror";
  const urban = ["noir","cyberpunk","modern","superhero","urbanfantasy"].includes(key);
  const arid = key === "western" || key === "postapoc";
  const steel = key === "scifi" || key === "spaceopera";
  const tau = Math.PI*2;
  function line(x: number,y: number,x2: number,y2: number,z: number,w: number,color: string,rig=0,lit=0) {
    put("block",(x+x2)/2,(y+y2)/2,z,w,Math.hypot(x2-x,y2-y),w,color,lit,-Math.atan2(x2-x,y2-y),0,0,rig);
  }
  function cliff(x: number,z: number,w: number,y: number, green=true) {
    const earth = arid ? "#914632" : "#343750";
    const grass = arid ? "#e38d4d" : gothic ? "#485059" : "#48746a";
    put("stone",x,y-1.7,z,w,3.55,w*.86,earth);
    for(let i=0;i<24;i++){
      const a = i*2.4, r = Math.sqrt(rand())*.47;
      const top = y-.53*r+rand()*.17;
      const width = w*(.16+rand()*.21);
      const px=x+Math.sin(a)*r*w, pz=z+Math.cos(a)*r*w*.7;
      put("stone",px,top-1.72,pz,width,3.55,width,earth,0,(rand()-.5)*.28,a);
      if (green) put("stone",px,top-.09,pz,width*1.08,.37,width,grass,0,rand()*.24,a);
    }
  }
  function pines(x: number,z: number,width: number,y: number,n: number,s=1) {
    for (let i=0;i<n;i++) {
      const xx=x+width*(rand()-.5), zz=z+rand()*.65;
      const h=(.28+.74*rand()**2)*s;
      put("block",xx,y+h*.2,zz,.04*s,h*.6,.04*s,ink);
      for (let j=0;j<6;j++) put("spire",xx,y+h*(.235+.121*j),zz,h*(.42-.058*j),h*.4,h*(.42-.058*j),
        j===0 ? ink : gothic ? "#192333" : "#184247",0,0,i);
    }
  }
  function tree(x: number,y: number,z: number,s: number,autumn=false) {
    const branch = (x0:number,y0:number,l:number,a:number,n:number) => {
      const x1=x0+Math.sin(a)*l, y1=y0+Math.cos(a)*l;
      line(x0,y0,x1,y1,z,.18*l,ink);
      if(n>0) {
        branch(x1,y1,l*(.58+rand()*.3),a+.1+rand()*.64,n-1);
        branch(x1,y1,l*.78,a-.24-rand()*.76,n-1);
      } else if(!gothic) {
        const b=rand();
        put("stone",x1,y1,z+rand()*.3,s*.58,s*.33,s*.47,
          autumn ? (b<.5 ? "#b64619" : "#ff9926") : (b<.5 ? "#ca476b" : "#ffb1b8"),0,a*.17,a);
      }
    };
    branch(x,y,s*.52,-.12,5);
  }
  function pennant(x:number,y:number,z:number,s:number,rig=2) {
    put("block",x,y,z,s*.022,s*.74,s*.022,brass,0,0,0,0,rig);
    put("canvas",x+s*.24,y+s*.24,z,s*.52,s*.19,s*.34,red,0,-.14,0,0,rig);
  }
  function castle(x:number,z:number,s:number) {
    const y=-.74, wall=gothic ? "#48405b" : "#927683";
    cliff(x,z,s*3,y-.16);
    for (let i=0;i<11;i++) {
      const a=i*2.4, r=i?(.32+rand()*.78):0;
      const px=x+Math.cos(a)*r*s, pz=z+Math.sin(a)*r*s;
      const h=(i? .44+1.24*(1-r)+rand()*.57:1.76)*s;
      const w=(i?.19+rand()*.29:.49)*s;
      const top=y+h, roof=w*(1.45+rand()*.76);
      put("cylinder",px,y+h/2-.18,pz,w,h+.36,w,wall);
      for(const dy of [0,.12]) put("cylinder",px,top-w*dy,pz,w*1.22,w*.056,w*1.22,brass);
      put("spire",px,top+.5*roof,pz,w*1.37,roof,w*1.37,slate);
      put("spire",px,top+roof,pz,w*.12,w*.77,w*.12,brass);
      if(i%3===0) pennant(px,top+roof+.12,pz,w*.94);
      for(let k=0;k<3;k++) for(let j=0;j<4;j++) {
        const t=(j-1.5)*.7;
        put("block",px+Math.sin(t)*w*.49,top-(.35+.51*k)*w,pz+Math.cos(t)*w*.49,w*.093,w*.23,.023,
          gothic ? "#ff6149" : warm,rand()<.8?1:0,0,t);
      }
    }
    for (let i=0;i<13;i++) {
      const xx=x+(i-6)*s*.165, yy=y+.16+s*rand()*.22;
      put("block",xx,yy-.3,z+s*.86,.18*s,.59,.35*s,wall);
      put("roof",xx,yy+.07,z+s*.86,.24*s,.24,.39*s,"#632e40");
      put("block",xx,yy-.13,z+s*1.05,.046,.1,.02,warm,1);
    }
    if(gothic) {
      for(let i=0;i<8;i++) put("hoop",x,y+.64,z+s*1.09,.48*s,.48*s,.7,"#ff3445",1,0,.2,i*.43);
      put("hoop",x,y+.64,z+s*1.09,.64*s,.64*s,.7,warm,1);
    }
    pines(x-1.2*s,z+.35,.9,y-.16,9);
    pines(x+1.1*s,z+.26,.7,y-.24,8,.76);
    // Thin cascades flow at different speeds over the sea wall.
    for(let i=0;i<14;i++) put("block",x+.42*s+.016*i,-1.54,z+1.18*s,.018,1+rand()*.12,.012,
      gothic ? "#874452" : "#78c6ff",2,0,0,-.18);
  }
  function pagoda(x:number,z:number,n:number) {
    cliff(x,z,2.9,-.65);
    for(let i=0;i<n;i++) {
      const y=-.48+.41*i, w=1.47-i*.16;
      put("block",x,y,z,w*.54,.53,w*.54,"#982733");
      put("block",x,y+.03,z,w*.56,.145,w*.56,warm,.91);
      for(let j=-3;j<=3;j++) put("block",x+j*w*.046,y,z+w*.29,.026,.35,.03,ink);
      put("roof",x,y+.32,z,w,.35,w,ink);
      for(const side of [-1,1]) {
        line(x,y+.13,x+side*w*.45,y+.16,z+w/2,.045,brass);
        line(x+side*w*.45,y+.16,x+side*w*.6,y+.245,z+w/2,.045,brass);
        put("globe",x+side*w*.406,y+.035,z+w/2,.085,.14,.085,"#ff4e1e",1);
      }
    }
    const peak=n*.41-.36;
    put("spire",x,peak+.19,z,.12,.73,.12,brass);
    for(let i=0;i<7;i++) put("cylinder",x,peak+i*.065,z,.23-i*.025,.035,.23-i*.025,brass);
    tree(x+.99,-.82,z+.61,.82);
    tree(x-.93,-.95,z+.53,.63);
  }
  function gate(x:number,z:number,s:number) {
    for(const dir of [-1,1]){
      put("cylinder",x+dir*s*.49,-1.94+s*.82,z,.111*s,s*1.8,.111*s,red,0,dir*.05);
      put("block",x,-1.94+s*(1.58+dir*.12),z,s*1.58,.094*s,.13*s,red);
      line(x,-1.94+s*1.75,x+dir*s*.94,-1.94+s*1.82,z,.09*s,ink);
    }
    put("block",x,-1.94+s*1.6,z+.08,.17*s,.29*s,.035,brass);
  }
  function ship(x:number,z:number,s:number,sky=false) {
    const rig=sky?6:1, y=sky?2.95:-1.83;
    const add:Place=(type,xx,yy,zz,w,h,d,c,g=0,a=0,b=0) =>
      put(type,x+xx*s,y+yy*s,z+zz*s,w*s,h*s,d*s,c,g,a,b,0,rig);
    for(let j=-10;j<=10;j++) {
      const r=j/10,h=.27+.14*r**4;
      add("block",r*.97,.04+r**4*.092,0,.105,h,.51-.37*r**2,"#492537");
      add("block",r*.97,h*.5+.04+r**4*.092,0,.105,.03,.54-.37*r**2,brass);
      if(j%2===0) add("block",r*.97,.061+r**4*.09,.268-.18*r**2,.061,.048,.024,warm,1);
    }
    add("block",-.77,.36,0,.39,.18,.34,slate);
    add("block",-.77,.39,.18,.34,.07,.02,warm,1);
    if(sky) {
      add("globe",0,1,0,2.73,.92,.9,"#da814b");
      for(let j=-5;j<=5;j++) add("hoop",j*.21,1,0,.934*Math.sqrt(1-(j/6.6)**2),.934*Math.sqrt(1-(j/6.6)**2),1,brass,0,0,Math.PI/2);
      for (let j=-3;j<=3;j++) add("block",j*.28,.53,0,.024,.87,.02,ink,0,-j*.055);
      add("roof",-1.26,1.07,0,.64,.86,.34,red,0,.35);
      add("globe",.26,1,.43,.28,.28,.07,pale,1);
      return;
    }
    for(let j=-1;j<=1;j++) {
      const px=j*.57, h=1.7-.37*Math.abs(j);
      add("cylinder",px,h*.5,0,.037,h,.037,ink);
      pennant(x+px*s,y+h*s,z,.55*s,1);
      for(let k=0;k<3;k++) {
        const w=.64-.13*k, dy=.28+(h-.3)*(k+.5)/3;
        add("canvas",px,dy,.035,w,(h-.39)/3,.79,k===2?"#e63924":"#ffdea4",.32,-.04,.34);
        if(k===1 && j===0){
          add("hoop",px,dy,.222,.195,.195,.4,"#912e31",0,-.04,.34);
          add("shard",px,dy,.229,.102,.166,.04,red,0,-.04,.34);
        }
        add("block",px,dy+(h-.41)/6,.035,w,.023,.022,ink,0,-.04,.34);
      }
      for(const dir of [-1,1]) line(x+px*s,y+(h-.14)*s,x+(px+dir*.46)*s,y+.23*s,z,.011*s,ink,1);
    }
    add("cylinder",1.02,.41,0,.03,.95,.03,ink,0,-1.17);
    for (const side of [-1,1]) {
      line(x+side*1.1*s,y+.36*s,x,y+1.58*s,z+.01,.01*s,ink,1);
      for(let k=0;k<5;k++) line(x+side*.57*s,y+1.11*s,x+side*(.48+k*.047)*s,y+.22*s,z+.2*s,.006*s,brass,1);
    }
  }
  function tower(x:number,z:number,h:number,w:number,i:number) {
    const neon=key==="cyberpunk", hue=neon && i%2 ? "#ff2597" : steel || neon || key==="none" ? blue : warm;
    const top=h-1.94, color=i%3?slate:ink;
    put("block",x,top-h*.5,z,w,h,w,color);
    put("block",x,top+.1,z,w*.69,.28,w*.69,color);
    put("block",x,top+.31,z,.024,.55,.024,ink);
    if(i%3===0){
      for(let k=0;k<5;k++) put("block",x,top+.19+k*.096,z,w*(.62-k*.1),.117,w*(.62-k*.1),color);
      for(const d of [-1,1]) put("block",x+d*w*.39,top-h*.35,z+w*.51,.021,h*.72,.021,brass,.46);
    }
    put("globe",x,top+.6,z,.045,.045,.045,"#ff513b",1);
    if(i%2) put("block",x,top-.4,z,w*1.02,.057,w*1.02,hue,1);
    for(let k=0;k<3;k++) {
      if(neon || steel || key==="none") put("block",x+w*(.25+.088*k),top-h*.23,z+w*.51,.018,h*.48,.018,hue,.73);
      for(let j=0;j<h*6;j++) if(rand()>.32) put("block",x+w*(k*.26-.34),top-.14-j*.16,z+w*.51,w*.141,.045,.023,
        rand()<.36?hue:pale,.58);
    }
  }
  function city(x:number,z:number,n:number,s:number) {
    for(let i=0;i<n;i++) tower(x+.65*(i-n/2)*s,z+rand()*1.4,(1.22+rand()*3.18)*s,.83*s,i);
  }
  function mill(x:number,z:number) {
    cliff(x,z,1.9,-.82);
    put("cylinder",x,-.27,z,.54,1.66,.54,stone);
    put("spire",x,.7,z,.83,.6,.83,red);
    for(let j=0;j<4;j++) {
      const a=Math.PI*.5*j;
      put("block",x+Math.cos(a)*.56,.46+Math.sin(a)*.56,z+.53,.85,.17,.045,pale,0,a,0,0,5,x);
      put("block",x+Math.cos(a)*.54,.46+Math.sin(a)*.54,z+.56,1.14,.041,.048,ink,0,a,0,0,5,x);
    }
    put("globe",x,.46,z+.57,.19,.19,.19,brass);
  }
  function town(x:number,z:number,n:number) {
    cliff(x,z,n*.79,-1.28);
    for(let j=0;j<n;j++) {
      const px=x+(j-(n-1)*.5)*.62, h=.36+rand()*.59;
      const y=h-1.38;
      put("block",px,y-h*.5,z,.61,h,.62,arid?"#ac5332":stone);
      put("block",px,y-.21,z+.32,.48,.16,.04,warm,.92);
      if(arid) {
        put("block",px,y,z+.3,.58,.2,.06,"#754135");
        put("block",px,y-.36,z+.46,.68,.042,.42,brass);
      } else {
        put("roof",px,y+.22,z,.8,.47,.83,j%2?slate:red);
        put("block",px-.22,y+.18,z,.086,.42,.12,ink);
      }
      for(let i=-1;i<=1;i++) put("block",px+.19*i,y-.2,z+.35,.03,.27,.042,ink);
    }
  }
  function orrery(x:number,y:number,z:number,r:number) {
    for(let i=0;i<4;i++) put("hoop",x,y,z,r+i*.14,r+i*.14,1,i%2?blue:brass,i%2,.43,.71,.12);
    for(let i=0;i<22;i++){
      const a=i*tau/22;
      put("block",x+r*.383*Math.cos(a),y+r*(.49*Math.sin(a)+.14*Math.cos(a)),z-r*.33*Math.cos(a),
        .19,.28,.46,ink,0,a,.57);
    }
    put("shard",x,y,z,.34,.81,.34,blue,1);
  }
  function fleet() {
    for(let i=0;i<10;i++){
      const z=2+rand()*7, x=(i%2?1:-1)*(1+rand()*5), y=.6+rand()*2, s=i? .42:.99;
      put("shard",x,y,z,1.7*s,.25*s,.51*s,slate,0,0,-.27,0,4,.11);
      put("block",x-.44*s,y,z+.13*s,.67*s,.052*s,.07*s,blue,1,0,-.27,0,4,.11);
      put("roof",x-.09*s,y+.12*s,z,.51*s,.19*s,.24*s,ink,0,0,-.27,0,4,.11);
    }
  }
  function bridge(x:number,z:number) {
    put("block",x,-.94,z,4.64,.18,.29,slate);
    for(const d of [-1,1]) {
      const px=x+d*1.43;
      put("block",px,-.66,z,.13,2.62,.2,ink);
      for(let j=0;j<11;j++) {
        const u=j/10;
        line(x+d*u*1.43,-.62+1.2*u*u,x+d*u*1.43,-.94,z,.014,brass);
        line(x+d*u*1.43,-.62+1.2*u*u,x+d*(u+.1)*1.43,-.62+1.2*(u+.1)**2,z,.024,warm,0,.7);
      }
      line(px,.58,x+d*2.32,-.9,z,.034,ink);
    }
  }

  // Distant outcrops leave a notch in the landscape for the central light.
  for (const side of [-1,1]) {
    for(let i=0;i<44;i++) {
      const z=-5-rand()*11, x=(1.36+rand()*16)*side;
      const h=(1+rand()**1.6*2.87)*Math.min(1,Math.abs(x)*.176);
      put(arid?"cylinder":"stone",x,-2,z,1+rand()*2.55,h*1.84,2.53,arid?"#a44d35":slate,0,rand()*.38*side,i);
    }
    cliff(side*6.33,-1,4.4,-.43);
    if(!arid && !urban && !steel) pines(side*6.2,.14,4,-.75,19,1.66);
    // Close foreground at the foot of the frame moves faster than the horizon.
    cliff(side*4.83,6.99,3,-1.66);
    if(!urban && !steel && !arid) pines(side*4.23,7.31,2.22,-1.79,17,1.44);
    for(let i=0;i<42;i++) {
      put("stone",side*(1.68+rand()*6.44),-1.97,-3+rand()*7,.52*rand(),rand()*.46,.53,ink,0,0,i);
    }
  }
  // Animated details stay in world space so they appear in the tide too.
  if(key==="eastasian" || key==="none" || key==="urbanfantasy") {
    for(let i=0;i<(key==="none"?12:34);i++){
      const x=rand()*10-5, z=rand()*6-3, s=.044+rand()*.066;
      const offset=rand();
      put("cylinder",x,-2.16,z,s,1.46*s,s,"#ff8d3a",1,0,0,0,7,offset);
      put("cylinder",x,-2.16+.71*s,z,s,.16*s,s,red,0,0,0,0,7,offset);
    }
  }
  if(!urban && !steel && key!=="eastasian" && key!=="steampunk") {
    for(let i=0;i<12;i++){
      const phase=.41+i*.009, y=1.12+Math.abs(i-5.5)*.13+rand()*.31;
      for(const side of [-1,1]) put("shard",side*.059,y,-3+i*.17,.125,.027,.074,ink,0,0,0,0,8,side*phase);
    }
  }
  if(urban && key!=="urbanfantasy") {
    for(let i=0;i<15;i++){
      const dir=i%2?1:-1;
      put("block",rand()*4.6-2.3,-.819,1.25+dir*.07,.12,.027,.045,dir<0?"#fc4419":pale,1,0,0,0,9,dir);
    }
  }
  switch(key) {
    case "none":
      castle(-2.48,-.3,1.05);
      pagoda(3.08,-.24,4);
      city(5,-6,5,1.28);
      ship(.02,2.16,.93);
      ship(-4.8,-2.6,.67,true);
      break;
    case "fantasy":
    case "gothic":
      castle(-2.39,-.57,1.38);
      castle(3.38,-2.22,.94);
      town(1.8,.64,4);
      if(gothic) tree(4.15,-1.88,3.6,1.67);
      else { ship(.1,1.97,.65); ship(3.2,-3.6,.54,true); }
      break;
    case "pirate":
      ship(-.88,2.21,1.64);
      ship(1.48,-1,.99);
      ship(-3.64,-2,.74);
      cliff(3.35,-.67,2.3,-.64);
      for(let i=0;i<7;i++) put("cylinder",3.36,-.64+i*.29,-.67,.62-i*.044,.31,.62-i*.044,i%2?red:pale);
      put("cylinder",3.36,1.4,-.67,.45,.38,.45,warm,1);
      put("spire",3.36,1.79,-.67,.78,.54,.78,ink);
      break;
    case "eastasian":
      pagoda(-2.71,-.94,6);
      pagoda(3.56,-1.54,4);
      gate(.9,2.82,1.08);
      tree(3.83,-1.66,3.41,1.44);
      cliff(3.83,3.41,1.64,-1.49);
      tree(-4.19,-1.46,5.72,1.88);
      cliff(-4.19,5.72,1.69,-1.46);
      break;
    case "cozy":
      mill(2.62,.25);
      town(-1.88,.28,7);
      tree(-2.77,-1.3,-.46,1.63,true);
      pines(2.04,-.4,2.51,-1.2,14);
      break;
    case "steampunk":
      town(-2.45,-.38,7);
      city(3.52,-4.5,5,1);
      mill(-2.96,.76);
      ship(2.24,-.37,.84,true);
      for(let j=0;j<5;j++) {
        const x=1.34+j*.57, s=1.31-(j%2)*.62;
        put("hoop",x,.46,.32+j*.41,s,s,1.6,brass);
        for(let i=0;i<22;i++){
          const a=i*tau/22;
          put("block",x+s*.5*Math.cos(a),.46+s*.5*Math.sin(a),.32+j*.41,
            i%4===0?s:.21,.092,.135,brass,0,a,0,0,5,x);
        }
      }
      break;
    case "horror":
      tree(-2.68,-1.99,2.82,2.81);
      tree(2.84,-1.86,2.06,1.99);
      town(2.05,-2,3);
      for(let j=0;j<26;j++) {
        const x=rand()*8-4, z=rand()*3;
        put("block",x,-1.72,z,.07,.67,.11,ink);
        put("block",x,-1.53,z,.34,.063,.11,ink);
        put("globe",x+.11,-1.22,z,.045,.08,.045,warm,1,0,0,0,3);
      }
      break;
    case "western":
      town(-1.57,.29,8);
      cliff(-3.65,2.25,3.34,-1.61);
      cliff(3.81,2.25,3.47,-1.71);
      for(const x of [-2.12,-1.68]){
        put("hoop",x,-1.62,2.94,.42,.42,.8,brass);
        for (let i=0;i<6;i++) put("block",x,-1.62,2.94,.41,.012,.01,brass,0,Math.PI*i/6);
      }
      put("block",-1.9,-1.71,2.66,.91,.22,.47,ink);
      put("cylinder",-1.9,-1.37,2.66,.55,.9,.55,pale,0,Math.PI/2);
      mill(2.36,-.35);
      for(let j=0;j<5;j++){
        const x=(j%2?1:-1)*(2.77+j*.49);
        put("cylinder",x,-1.33,2.25,.11,1.81,.11,"#293638");
        for(const d of [-1,1]) {
          line(x,-1.42,x+.19*d,-1.29,2.25,.085,ink);
          line(x+.19*d,-1.29,x+.19*d,-1+rand()*.2,2.25,.085,ink);
        }
      }
      break;
    case "postapoc":
      city(-3.38,-5,6,.96);
      for(let i=0;i<8;i++){
        const x=1+i*.49;
        const h=1+rand()*3;
        put("block",x,-1.39,-.13,.49,h,.52,slate,0,-.61);
        for(let j=0;j<10;j++) {
          const dy=h*(j/20);
          put("block",x+.573*dy,-1.39+.819*dy,.15,.4,.041,.025,j%3?ink:warm,j%3?0:.8,-.61);
        }
        for(let j=0;j<8;j++) put("shard",x+rand()*.27,-1.48,.34,.16,rand()*1.63,.21,"#f65a18",2,0,0,0,3);
      }
      break;
    case "pulp":
      // A canvas-winged biplane circles the temple steps.
      put("globe",1.85,2.29,-1.6,1.6,.28,.36,red,0,-.04,0,0,10);
      for(const d of [-1,1]) {
        put("block",2,2.29+d*.19,-1.6,.5,.046,1.83,pale,0,0,.28,.24,10);
        put("block",2+d*.24,2.13,-.86,.032,.43,.036,ink,0,0,0,0,10);
        put("globe",2+d*.21,2.04,-1.46,.12,.12,.08,ink,0,0,0,0,10);
      }
      put("roof",1.22,2.46,-1.55,.35,.37,.14,red,0,.35,0,0,10);
      put("hoop",2.64,2.32,-1.6,.58,.58,.38,brass,0,0,1.42,0,10);
      for(const x of [-2.27,3.12]) {
        cliff(x,-1.4,4,-1.06);
        for(let i=0;i<9;i++) put("block",x,-1.06+i*.24,-1.46,3.21-i*.31,.26,3.11-i*.3,"#9a7547");
        for(let i=0;i<30;i++) put("block",x,-1.02+i*.067,.28-i*.044,.46,.08,.14,brass);
        put("block",x,1.36,-1.46,.66,.61,.66,stone);
        put("block",x,1.26,-1.1,.31,.43,.03,warm,1);
        put("roof",x,1.84,-1.46,1,.45,1,brass);
        pines(x+Math.sign(x)*1.44,.34,1.24,-1.15,12,1.83);
      }
      break;
    case "scifi":
    case "spaceopera":
      orrery(key==="scifi"?-2.84:2.6,.82,-.73,3.06);
      fleet();
      if(key==="scifi") city(3.38,-3,6,1.19);
      else {
        // A flooded observatory under the descending fleet.
        put("globe",-2.81,-1.72,-1.46,3.37,3.37,3.37,slate);
        for(let i=0;i<13;i++){
          const r=3.42*Math.sqrt(1-(i/13)**2);
          put("hoop",-2.81,-1.72+i*.13,-1.46,r,r,.91,i%3?brass:blue,i%3?0:1,0,0,Math.PI*.5);
        }
        put("spire",-2.81,.28,-1.46,.34,1.43,.34,brass);
        put("globe",-2.81,1,-1.46,.14,.14,.14,blue,1);
      }
      break;
    case "urbanfantasy":
    case "superhero":
    case "modern":
    case "noir":
    case "cyberpunk":
      city(-4.03,-4.72,8,1.28);
      city(4.52,-3.92,8,1.34);
      city(-3.72,.52,6,.93);
      city(3.77,.26,5,1);
      if (key==="urbanfantasy") { orrery(1.82,.38,1.16,2.41); town(-1.75,1.35,4); }
      else bridge(.14,1.25);
      if(key==="cyberpunk") fleet();
      if(key==="superhero") tower(2.34,.87,4.77,.62,3);
      if(key==="noir") {
        for(let i=0;i<8;i++) {
          const h=3-i*.3;
          put("block",-2.54,h*.5-1.94,2.5,.47+i*.095,h,.55+i*.085,"#111122");
          put("block",-2.54,h-1.94,2.5,.49+i*.095,.045,.57+i*.085,warm,.82);
        }
      }
  }
  return urban ? 2 : steel || key==="steampunk" ? 3 : arid || key==="pirate" || key==="eastasian" ? 1 : 0;
}
