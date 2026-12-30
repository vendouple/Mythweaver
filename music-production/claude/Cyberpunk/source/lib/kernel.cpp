// ClaudeCyberpunk DSP kernel: band-limited oscillators, nonlinear filters, dynamics, FDN reverb.
#include <cmath>
#include <vector>
#include <algorithm>
#include <cstring>
#define X extern "C" __declspec(dllexport)
static inline double blep(double t,double dt){ if(t<dt){t/=dt;return t+t-t*t-1;} if(t>1-dt){t=(t-1)/dt;return t*t+t+t+1;} return 0;}
X void saw(const double*f,int n,double ph,double sr,double*o){ for(int i=0;i<n;i++){double d=std::min(f[i]/sr,.45);o[i]=2*ph-1-blep(ph,d);ph+=d;if(ph>=1)ph-=1;} }
X void pulse(const double*f,const double*pw,int n,double ph,double sr,double*o){ for(int i=0;i<n;i++){double d=std::min(f[i]/sr,.45);double w=pw[i];double v=(ph<w?1:-1)+blep(ph,d);double q=ph+1-w;q-=std::floor(q);v-=blep(q,d);o[i]=v-(2*w-1);ph+=d;if(ph>=1)ph-=1;} }
// hard-synced saw, 4x internal oversampling with a short FIR-free box decimator + one-pole
X void syncsaw(const double*f,const double*ratio,int n,double ph,double sr,double*o){ double m=ph,s=ph; for(int i=0;i<n;i++){double a=0;for(int k=0;k<8;k++){double d=f[i]/sr/8;m+=d;s+=d*ratio[i];if(m>=1){m-=1;s=m*ratio[i];}s-=std::floor(s);a+=2*s-1;}o[i]=a/8;} }
// zero-delay 4-pole ladder with tanh drive, 2x oversampled. mode 0 lp24, 1 lp12, 2 bp, 3 hp24
X void ladder(const double*x,int n,const double*fc,const double*res,double drive,int mode,double sr,double*o){
  double s[4]={0,0,0,0}; double prev=0; const double sr2=sr*2;
  for(int i=0;i<n;i++){ double out=0; for(int k=0;k<2;k++){ double in=(k==0?.5*(prev+x[i]):x[i])*drive;
    double g=std::tan(M_PI*std::min(std::max(fc[i],15.0),sr*.46)/sr2),G=g/(1+g),kq=res[i]*4;
    double S=(G*G*G*s[0]+G*G*s[1]+G*s[2]+s[3])/(1+g); double y=(G*G*G*G*in+S)/(1+kq*G*G*G*G);
    double u=std::tanh(in-kq*std::tanh(y)); double v[4],p=u; for(int j=0;j<4;j++){double w=(p-s[j])*G;v[j]=w+s[j];s[j]=v[j]+w;p=v[j];}
    double r= mode==0?v[3]:mode==1?v[1]:mode==2?(v[1]-v[3])*2:(u-4*v[0]+6*v[1]-4*v[2]+v[3]); out+=.5*r;} prev=x[i]; o[i]=out*(1+res[i]*1.2);} }
X void svf(const double*x,int n,const double*fc,const double*q,int mode,double sr,double*o){ double a=0,b=0; for(int i=0;i<n;i++){double g=std::tan(M_PI*std::min(std::max(fc[i],10.0),sr*.47)/sr),k=1/q[i];double h=(x[i]-(g+k)*a-b)/(1+g*(g+k));double bp=g*h+a;a=g*h+bp;double lp=g*bp+b;b=g*bp+lp;o[i]=mode==0?lp:mode==1?bp*k:mode==2?h:lp+h;} }
// feed-forward compressor gain (key = linear detector input)
X void comp(const double*key,int n,double thr,double ratio,double att,double rel,double knee,double sr,double*g){ double e=0;double ca=std::exp(-1/(att*sr)),cr=std::exp(-1/(rel*sr)); for(int i=0;i<n;i++){double l=20*std::log10(std::fabs(key[i])+1e-9)-thr;double r=l<=-knee/2?0:l>=knee/2?l*(1-1/ratio):(1-1/ratio)*(l+knee/2)*(l+knee/2)/(2*knee);e=r>e?ca*e+(1-ca)*r:cr*e+(1-cr)*r;g[i]=std::pow(10,-e/20);} }
// brick-wall lookahead limiter gain from a peak envelope. two-stage release.
X void limgain(const double*pk,int n,double ceil,int look,double relf,double rels,double sr,double*g){ std::vector<double> r(n); for(int i=0;i<n;i++) r[i]=pk[i]>ceil?ceil/pk[i]:1;
  std::vector<double> m(n); std::vector<int> dq(n+1); int h=0,t=0; for(int i=0;i<n+look;i++){ if(i<n){ while(t>h&&r[dq[t-1]]>=r[i])t--; dq[t++]=i;} int c=i-look; if(c>=0){ while(dq[h]<c)h++; m[c]=r[dq[h]]; } }
  double a=1,b=1; double cf=std::exp(-1/(relf*sr)),cs=std::exp(-1/(rels*sr)); for(int i=0;i<n;i++){ a=m[i]<a?m[i]:1-(1-a)*cf; if(a>1)a=1; b=b+(m[i]-b)*(m[i]<b?1-std::exp(-1/(.03*sr)):1-cs); m[i]=std::min(a,std::max(b,m[i])<a?std::max(b,m[i]):a); if(m[i]>r[i])m[i]=r[i]; }
  double s=0; std::vector<double> q(n+look+1,1.0); // moving average over look window smooths attack without overshoot
  std::vector<double> mm(n); { int h2=0,t2=0; std::vector<int> d2(n+1); for(int i=0;i<n;i++){ while(t2>h2&&m[d2[t2-1]]>=m[i])t2--; d2[t2++]=i; while(d2[h2]<i-look)h2++; mm[i]=m[d2[h2]]; } }
  // mm[i] = min over [i-look,i] of m (m already looks ahead): average keeps bound
  s=look*mm[0]; for(int i=0;i<n;i++){ s+=mm[i]-(i-look>=0?mm[i-look]:mm[0]); g[i]=s/look; } }
// 16-line modulated FDN reverb, stereo in/out
X void fdn(const double*l,const double*r,int n,double size,double t60lo,double t60hi,double fx,double mod,double sr,double*ol,double*orr){
  const int N=16; static const double ms[N]={29.7,33.1,37.9,41.3,43.7,48.1,53.3,56.9,61.1,67.3,71.9,76.7,83.3,89.9,97.1,103.7};
  std::vector<std::vector<double>> d(N); int len[N],w[N]; double lp[N],gl[N],gh[N],ph[N]; double a=std::exp(-2*M_PI*fx/sr);
  for(int j=0;j<N;j++){len[j]=(int)(ms[j]*size*sr/1000);d[j].assign(len[j]+200,0);w[j]=0;lp[j]=0;gl[j]=std::pow(10,-3*len[j]/sr/t60lo);gh[j]=std::pow(10,-3*len[j]/sr/t60hi);ph[j]=j*.7;}
  for(int i=0;i<n;i++){ double y[N],sum=0,L=0,R=0; for(int j=0;j<N;j++){ ph[j]+=2*M_PI*(.31+.043*j)/sr; double dl=len[j]+mod*(1+std::sin(ph[j])); int M=d[j].size(); double p=w[j]-dl; while(p<0)p+=M; int k=(int)p; double f=p-k; double v=d[j][k]*(1-f)+d[j][(k+1)%M]*f;
      lp[j]=a*lp[j]+(1-a)*v; y[j]=gl[j]*lp[j]+gh[j]*(v-lp[j]); sum+=y[j]; if(j&1){R+=(j&2?1:-1)*y[j];}else{L+=(j&2?1:-1)*y[j];} }
    sum*=2.0/N; for(int j=0;j<N;j++){ int M=d[j].size(); d[j][w[j]]=((j&1)?r[i]:l[i])*((j&4)?1:-1)*.5+y[j]-sum; w[j]=(w[j]+1)%M;} ol[i]=L*.5; orr[i]=R*.5; } }
// modal bank: sum of decaying sines for struck metal
X void modal(int n,int m,const double*f,const double*a,const double*t,double sr,double*o){ memset(o,0,n*sizeof(double)); for(int j=0;j<m;j++){ if(f[j]>sr*.47)continue; double r=std::exp(-6.9/(t[j]*sr)),w=2*M_PI*f[j]/sr,c=2*r*std::cos(w),y1=0,y2=0,b=a[j]*std::sin(w); double z=b; for(int i=0;i<n;i++){double y=c*y1-r*r*y2+(i==0?z:0);y2=y1;y1=y;o[i]+=y;} } }
