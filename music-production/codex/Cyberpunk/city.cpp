// The city at night. Offline stereo instrument rack. Input notes are in seconds.
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <string>
#include <vector>
#include <fstream>
using namespace std;
constexpr int R=44100, M=16384;
constexpr float h=1.f/R;
static float wave[M], saw[10][M];
constexpr float pi=3.14159265f;
float clamp1(float x){return min(1.f,max(0.f,x));}
float sat(float x){x=min(3.f,max(-3.f,x));return x*(27+x*x)/(27+9*x*x);}
float sn(float x){return wave[int(x*M)&(M-1)];}
float tri(float x){return abs(4*(x-floorf(x))-2)-1;}
float hz(float p){return 440*exp2f((p-69)/12);}
uint32_t state=3321;
float noise(){state^=state<<13;state^=state>>17;state^=state<<5;return int32_t(state)/2147483648.f;}
struct LR{
 float l=0,r=0;
 LR operator+(LR a)const{return {l+a.l,r+a.r};}
 LR operator*(float x)const{return {l*x,r*x};}
 void operator+=(LR a){l+=a.l;r+=a.r;}
};
struct Filter{
 float a=0,b=0;
 float lp(float x,float f,float res=0){
  f=clamp(f,.0003f,.84f);
  float fb=res*(1.f+1.f/(1.f-f));
  a+=f*(x-a+fb*(a-b));b+=f*(a-b);return b;
 }
};
enum Sound{kick,snare,rim,hat,ohat,clap,tom,can,clink,crash,wind,zap,crush,thump,bed,
 sine,drive,fret,octave,rolling,reese,steel,bite,dirty,growl,slip,softsub,dub,octane,
 silk,haze,cloud,juno,frost,cold,voices,brass,
 anthem,glass,sawlead,guitar,cut,bell,marimba,koto,ep,tine,voice,velvet,acid,plink,pulse,organ,whistle,reed,siren,alarm,bits,chop,stab,scream,sax,metal,piano,chug,pluck};
vector<LR> drums,bass,keys,room,delaybus;
vector<float>duck;
int countSamples;
float pump,beat,seedTone;
void note(int kind,float start,float dur,float n,float amp,float pan,float bend,float color,float send){
 int st=round(start*R);if(st<0||st>=countSamples)return;
 bool perc=kind<=bed,low=kind>=sine&&kind<=octane,pad=kind>=silk&&kind<=brass;
 auto &bus=perc?drums:(low?bass:keys);
 float f=hz(n),age=noise(),width=.002f+color*.005f,det=noise()*.0015f;
 int tab=clamp(int(log2f(15500/f)),0,9);
 float *sw=saw[tab];
 auto S=[&](float a){return sw[int(a*M)&(M-1)];};
 float att=low?.004f:pad?.22f:.016f,rel=low?.043f:pad?.94f:.19f;
 if(kind==frost||kind==cloud||kind==haze||kind==voices){att=.36;rel=1.56;}
 if(kind==juno||kind==brass){att=.052;rel=.45;}
 if(kind==organ||kind==voice||kind==sax||kind==velvet){att=.068;rel=.34;}
 if(kind==koto||kind==marimba||kind==ep||kind==bell||kind==tine||kind==glass||kind==guitar||kind==pluck||kind==piano||kind==plink||kind==stab||kind==metal||kind==acid||kind==chug||kind==bits)att=.0025;
 if(kind==chug||kind==bits||kind==stab||kind==cut||kind==acid)rel=.041;
 if(kind==ep||kind==piano||kind==bell||kind==glass||kind==koto)rel=.51;
 if(kind==growl||kind==softsub)att=.055;
 if(perc){att=.00065f;rel=.008f;}
 float a=0,b=age,c=.5,d=noise(),drift=0,bn=exp2f(bend/12)-1;
 float pa=sqrtf(1-pan),pb=sqrtf(1+pan);
 float wa=1.f/att,wr=1.f/rel;
 Filter fl,fr,body,edge;
 float decay=1,slow=1,click=1,fall=1,fade=1,jitter=0;
 float sd=expf(-h*2.1f),cd=expf(-h*32.f),fd=expf(-h*10.f);
 float dd=expf(-h*(kind==kick?9.f:kind==tom?8:kind==snare?16:kind==clap?19:kind==hat?57:kind==ohat?10:kind==clink?20:kind==rim?32:kind==crash?2.55:kind==thump?3.7:kind==koto?4.8:kind==marimba?7.9:kind==bell?1.95:kind==glass?1.64:kind==ep?1.52:kind==guitar?2.8:kind==acid?8:kind==chug?6:kind==sine?.9:kind==plink?6:kind==pluck?7:kind==can?18:kind==piano?1.12f:kind==metal?1.5f:kind==tine?2.45:kind==fret?2.8:0));
 float gd=expf(-h*(low?23.f:14.f));
 int len=min(countSamples-st,int((dur+rel)*R));
 if(kind==kick||kind==thump)for(int j=0;j<min(countSamples-st,int(.34*R));j++){
  float q=1-j/(.34f*R);duck[st+j]=max(duck[st+j],q*q*min(1.f,amp*1.7f));}
 for(int j=0;j<len;j++){
  float t=j*h;
  float env=min(1.f,t*wa)*clamp1(1-(t-dur)*wr);env*=env*(3-2*env);
  float x=0,y=0;
  if(perc){
   float w=noise(),v=noise();
   float hi=w-edge.lp(w,.63f);
   switch(kind){
    case kick:a+=f*h*(1+2.81f*click+1.9f*click*click*click);x=sat((sn(a)+.16f*sn(2*a)+.26f*hi*click*click*click)*(1.1f+1.25f*color))*decay;break;
    case thump:a+=f*h*(1+.82f*click);x=(sn(a)+.35f*sn(a*1.54f)+.26f*body.lp(w,.09f)*fall)*decay;break;
    case snare:a+=h*f*(1+.55f*click);x=(1.07f*sn(a)*fall+.35f*sn(1.65f*a)*click+1.14f*(fl.lp(w,.49f+seedTone*.27f)-body.lp(w,.19f))+.19f*hi)*decay;break;
    case clap:x=(fl.lp(w,.65f)-body.lp(w,.118f))*1.8f*(t<.035f?.48f+.45f*sn(t*78):1)*decay;break;
    case rim:x=(sn(t*f)+.47f*sn(1.61f*t*f)+.39f*w)*decay;break;
    case tom:a+=h*f*(1+.96f*click);x=(sn(a)+.3f*sn(a*1.63f)+.3f*w*click)*decay;break;
    case can:case clink:x=(sn(t*f+.34f*sn(1.42f*t*f))+.45f*sn(t*f*2.21f)+.48f*w)*decay;break;
    case ohat:case hat:x=(hi+.2f*sn(6680*t+.55f*sn(t*3452)))*decay;break;
    case crash:x=(hi+.23f*w)*decay;y=.63f*(v-fr.lp(v,.64f))*decay;break;
    case wind:{float u=t/dur;x=(fl.lp(w,.03f+u*u*.69f,.62f)-body.lp(w,.02f))*u*u;y=.52f*fr.lp(v,.34f)*u;break;}
    case zap:a+=h*f*(.24f+click*3.3f);x=(sn(a+.4f*sn(1.35f*a))+.25f*w)*fall;break;
    case crush:if(j%int(9+20*color)==0)jitter=w;x=(jitter+.39f*sn(f*t))*(sn((18+seedTone*19)*t)>.15f?1.f:.075f)*slow;break;
    case bed:x=(fl.lp(w,.45f)-body.lp(w,.016f))*(.68f+.27f*sn(t*.31f));y=fr.lp(v,.54f)*.78f;break;
   }
  }else{
   float lfo=sn(t*(.23f+.12f*seedTone)+age);
   float vib=low?0:(pad?.0017f:(kind==guitar||kind==sax||kind==scream?.014f:.005f))*sn((5.1f+age*.44f)*t)*clamp1((t-.09f)*3.3f);
   float step=f*h*(1+bn*fade+vib+det*.68f*lfo);
   a+=step;b+=step*(1+width);c+=step*(1-width*.83f);d+=step*(1+width*.41f);
   float A=sn(a);
   float cutoff=.115f+color*.33f;
   if(low){
    float sub=.84f*A+.16f*sn(2*a);
    float raw=.58f*S(2*a)+.24f*S(2*b)+.18f*S(a);
    float g=.5f+.5f*sn(t/(beat*2)+age);
    switch(kind){
     case sine:case softsub:case dub:x=(sub+.12f*sn(3*a)*slow+.15f*sn(a+.65f*sn(a*2)*fall))*(.76f+.24f*slow);break;
     case fret:x=.94f*sn(a+.27f*sn(a*2)*slow)+.25f*sn(2*a+.2f*sn(3*a))+.33f*sn(a*3)*decay+.16f*noise()*click*click;x*=.65f+.35f*slow;break;
     case steel:case bite:case dirty:case growl:case reese:{
      float w=sn(a+.36f*sn(2*a+sn(3*a)*g)*(.38f+color));
      float grit=body.lp(raw*1.6f+.51f*w,.025f+.19f*color*(.22f+fall+g),.41f);
      x=.76f*sub+.57f*sat(grit*(kind==dirty?4.f:2.5f));
      if(kind==bite||kind==steel)x+=.25f*sat(raw*3)*(.36f+fall);
      if(kind==reese||kind==growl)y=.26f*(S(2*b)-S(2*c));break;}
     default:x=.82f*sub+.62f*body.lp(raw,.048f+color*(.056f+.28f*fall),.32f);break;
    }
   }else if(pad){
    float m=(S(a)+S(b)+S(c)+S(d))*.25f;
    x=m+.21f*sn(a);y=.25f*(S(b)-S(c))+.14f*(A-sn(d));
    cutoff=.036f+(.049f+.143f*color)*(.82f+.31f*lfo);
    if(kind==frost){x+=.14f*sn(2.01f*a+.18f*sn(b*2.5f));cutoff+=.08f;}
    if(kind==cold){x=.65f*x+.19f*sn(2*a)+.11f*sn(a*3.01f);cutoff+=.045f;}
    if(kind==voices){x=.54f*A+.38f*sn(b*2+.135f*sn(a))+.18f*sn(c*3)+.23f*m;y=.23f*(sn(b)-sn(c));cutoff=.23f;}
    if(kind==juno||kind==brass){x+=.32f*S(c*2);cutoff+=.066f+slow*.14f;}
    if(kind==cloud)x=.75f*x+.23f*sn(2*b)+.17f*sn(3*c);
    x=fl.lp(x,cutoff);y=fr.lp(y,cutoff);
   }else{
    float un=.36f*S(a)+.24f*S(b)+.23f*S(c)+.17f*S(d);
    float wide=.32f*(S(b)-S(c));
    switch(kind){
     case anthem:case sawlead:case scream:case stab:case cut:{
      x=un+.28f*S(2*c)+.29f*A;y=wide+.12f*(S(2*b)-S(2*c));
      if(kind==anthem||kind==sawlead)x+=.19f*S(2*b)+.12f*sn(3*a);if(kind==scream)x=sat(2.75f*x+.42f*sn(a+.47f*sn(2*a)));
      if(kind==stab){x+=.36f*S(a*.5f);cutoff+=.21f*fall;x*=.47f+.53f*fall;}
      if(kind==cut)x*=sn(2*t/beat+.2f)>-.43f?1:.09f;
      x=fl.lp(x,cutoff+.077f*lfo,.21f);y=fr.lp(y,cutoff);break;}
     case plink:case pluck:case acid:case pulse:
      x=(S(a)-S(a+.43f+.07f*lfo))*.7f+.39f*un+.16f*A;
      x=fl.lp(x,.056f+.042f*color+(.13f+.41f*color)*(kind==pulse?slow:fall),kind==acid?.83f:.32f);
      if(kind==acid)x=sat(2.4f*x);
      x*=.32f+.68f*decay;y=wide*.3f*decay;break;
     case bell:case glass:case marimba:
      x=sn(a+(.105f+.38f*color)*sn(a*(kind==glass?2.006f:kind==bell?3.51f:3.f))*slow)+.18f*sn(4.012f*b)*fall+.22f*sn(2.003f*c)*slow;
      y=.16f*(sn(b)-sn(c));x*=decay;y*=decay;break;
     case koto:case guitar:case chug:{
      float w=sn(a+.26f*sn(2*a)*slow)+.45f*sn(2.001f*a)+.28f*sn(3.002f*a)*slow+.2f*sn(4.011f*a)*decay+.15f*sn(6.022f*a)*fall;
      w+=.22f*noise()*click+.21f*un*slow;
      if(kind==chug){w=sat(4*(w+.67f*sn(a*1.5f)+.32f*sn(3.006f*a)))+.47f*sat(3*(S(a)+S(1.501f*a)));y=.37f*sat(3*(S(b)-S(c)))*decay;}
      if(kind==koto)w+=.36f*sn(3.015f*a)*fall+.45f*sn(5.03f*a)*click;
      if(kind==guitar){w+=.28f*sn(a*3.999f+.25f*sn(5*a))*slow+.26f*sn(a*5.014f)*decay;w=sat(w*(.96f+.61f*color));}if(kind==guitar)y=.33f*(sn(b)-sn(c))*(.43f+.57f*decay);
      x=fl.lp(w,.18f+.37f*color,.13f)*(kind==guitar?.37f+.63f*decay:decay);break;}
     case ep:case tine:case piano:
      x=sn(a+(.07f+.32f*color)*sn(a*(kind==tine?2.01f:1.f))*slow)+.28f*sn(b*2)*slow+.16f*sn(a*3.008f)*fall+.11f*sn(6.98f*a)*click;
      if(kind==piano)x+=.26f*sn(d)+.18f*sn(2.005f*d)*slow+.2f*noise()*click*click;
      y=.12f*(sn(b)-sn(c));x*=decay;y*=decay;break;
     case organ:x=A+.46f*sn(b*2)+.29f*sn(3*a)+.24f*sn(c*4)+.17f*sn(6*d);y=.22f*(sn(b)-sn(c));break;
     case voice:case chop:x=sn(a+.18f*sn(b))+.49f*sn(2*b)+.22f*sn(3*c)+.15f*sn(4*d);y=.25f*(sn(b)-sn(c));if(kind==chop)x*=.55f+.45f*fall;break;
     case reed:case sax:case velvet:case whistle:case alarm:case siren:
      x=sn(a+.068f*sn(2*a))+.19f*sn(2*b);
      if(kind==reed||kind==sax)x+=.27f*sn(3*a)+.28f*sn(2*a)+.14f*sn(4*d)+.21f*un+.05f*noise();
      if(kind==siren||kind==alarm)x+=.46f*sn(a+.38f*sn(3*t))+.37f*S(b);
      if(kind==velvet)x+=.26f*un+.32f*sn(c);
      y=.16f*(sn(b)-sn(c));x=fl.lp(x,.26f+.15f*color);break;
     case bits:x=(A+.31f*sn(3*a))*(.62f+.36f*sn(29*t));break;
     case metal:x=(sn(a+.72f*sn(a*2.72f)*slow)+.49f*sn(a*3.51f))*(.33f+.67f*decay);break;
    }
   }
  }
  float gain=amp*env;LR sig={(x+y)*gain*pa,(x-y)*gain*pb};
  bus[st+j]+=sig;
  if(send>0){room[st+j]+=sig*send;if(!perc&&!pad)delaybus[st+j]+=sig*send;}
  slow*=sd;decay*=dd;click*=cd;fall*=fd;fade*=gd;
 }
}

int main(int argc,char **argv){
 if(argc!=3)return 1;
 ifstream file(argv[1]);
 float seconds,bpm,spacing,wet,air;
 if(!(file>>seconds>>bpm>>pump>>spacing>>wet>>seedTone>>air>>state))return 2;
 beat=60/bpm;
 countSamples=round(seconds*R);
 for(int k=0;k<M;k++)wave[k]=sinf(2*pi*k/M);
 for(int i=0;i<M;i++){
  float v=0;int j=0;
  for(int k=1;k<=512;k++){v-=.63f*sn(float(k)*i/M)/k;if(k==(1<<j)){saw[j][i]=v;++j;}}
 }
 for(auto ptr:{&drums,&bass,&keys,&room,&delaybus})ptr->resize(countSamples);
 duck.resize(countSamples);
 int k;float start,duration,n,amp,pan,bend,color,send;
 while(file>>k>>start>>duration>>n>>amp>>pan>>bend>>color>>send)note(k,start,duration,n,amp,pan,bend,color,send);
 if(!file.eof())return 3;
 const int dl=round(spacing*beat*R),dr=round(beat*R);
 // Ping-pong send and an eight-line damped feedback hall
 int taps[8]={1321,1543,1831,1999,2243,2609,2939,3251};
 float memory[8][4096]={},tone[8]={},lp[8]={};
 LR delay={},dc={},lo={},top={};
 for(int i=0;i<countSamples;i++){
  LR tap={i>=dl?delaybus[i-dl].r:0,i>=dr?delaybus[i-dr].l:0};
  delay=delay*.61f+tap*.39f;
  delaybus[i]+=delay*.46f;
  LR feed=i>1159?room[i-1159]+delay*.35f:LR{};
  float sum=0;
  for(int j=0;j<8;j++){
   float v=memory[j][(i-taps[j])&4095];
   tone[j]+=.57f*(v-tone[j]);lp[j]+=.011f*(tone[j]-lp[j]);
   sum+=tone[j];}
  for(int j=0;j<8;j++){
   float v=(j%2?feed.l:feed.r)*(j%4<2?1:-1);
   memory[j][i&4095]=v*.37f+(tone[j]-.25f*sum-.055f*lp[j])*(.77f+wet*.13f);}
  LR tail={tone[0]+tone[2]-tone[5]-tone[7],tone[1]+tone[4]-tone[3]-tone[6]};
  float side=1-pump*duck[i];
  LR sig=drums[i]+bass[i]*(.2f+.8f*side)+keys[i]*side+(tail*.41f+delay*.46f)*(.42f+.58f*side);
  dc=dc*.9977f+sig*.0023f;sig=sig+dc*(-1);
  top=top*.69f+sig*.31f;
  sig=sig+(sig+top*(-1))*air;
  float out=min(1.f,min(i/(.008f*R),(countSamples-i)/(.11f*R)));
  drums[i]={sat(sig.l*1.17f)*out,sat(sig.r*1.17f)*out};
 }
 FILE *out=fopen(argv[2],"wb");if(!out)return 4;
 fwrite(drums.data(),sizeof(LR),countSamples,out);fclose(out);
}
