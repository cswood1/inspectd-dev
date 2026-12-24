#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{double x,y,z;}V;
static V v(double a,double b,double c){V r={a,b,c};return r;}
#define A(a,b) v((a).x+(b).x,(a).y+(b).y,(a).z+(b).z)
#define S(a,b) v((a).x-(b).x,(a).y-(b).y,(a).z-(b).z)
#define M(a,s) v((a).x*(s),(a).y*(s),(a).z*(s))
static double D(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static V N(V a){return M(a,1/sqrt(D(a,a)));}
static V X(V a,V b){return v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
static double cl(double x,double a,double b){return x<a?a:x>b?b:x;}
static double ss(double a,double b,double x){x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static double smax(double a,double b,double k){double h=fmax(k-fabs(a-b),0)/k;return fmax(a,b)+h*h*k*.25;}
static double smin(double a,double b,double k){return -smax(-a,-b,k);}
static double poly(const double(*p)[2],int n,double x,double y){double d=1e9;int s=0;
 for(int i=0,j=n-1;i<n;j=i++){double ex=p[j][0]-p[i][0],ey=p[j][1]-p[i][1],wx=x-p[i][0],wy=y-p[i][1];
  double t=cl((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1);double bx=wx-ex*t,by=wy-ey*t;double q=bx*bx+by*by;if(q<d)d=q;
  if((p[i][1]>y)!=(p[j][1]>y)&&x<ex*(y-p[i][1])/ey+p[i][0])s=!s;}
 return s?-sqrt(d):sqrt(d);}
#define SP 12
static double BP[400][2],GP[400][2];static int nb,ng;
static int spl(const double(*c)[2],int n,double(*o)[2]){int k=0;for(int i=0;i<n;i++){const double*a=c[(i+n-1)%n],*b=c[i],*d=c[(i+1)%n],*e=c[(i+2)%n];
 for(int j=0;j<SP;j++){double t=j/(double)SP,t2=t*t,t3=t2*t;for(int q=0;q<2;q++)o[k][q]=.5*((2*b[q])+(d[q]-a[q])*t+(2*a[q]-5*b[q]+4*d[q]-e[q])*t2+(3*b[q]-a[q]-3*d[q]+e[q])*t3);k++;}}return k;}
static const double B0[][2]={{2.27,.30},{2.33,.55},{2.27,.84},{2.10,.96},{1.60,1.035},{1.02,1.09},{0,1.10},{-1.2,1.12},{-1.95,1.13},{-2.20,1.06},{-2.26,.80},{-2.24,.45},{-2.10,.28},{-1.2,.24},{0,.23},{1.4,.23}};
static const double G0[][2]={{1.02,1.05},{.62,1.30},{.18,1.555},{-.25,1.635},{-.95,1.645},{-1.62,1.585},{-1.98,1.50},{-2.12,1.22},{-2.14,1.02},{-1,.95},{.4,.95}};
static const double WX[2]={1.40,-1.36};
#define WR .365
static double hw(double y){ // half width by height
 double w=.925; w-= .055*ss(.42,.22,y); w-=.018*exp(-pow((y-.60)/.10,2)); w+=.012*exp(-pow((y-.90)/.05,2)); w-=.05*ss(.98,1.12,y); return w;}
static double plan(double x,double w){ // half width taper by x
 double a=x>0?ss(1.35,2.42,x)*.30+ss(.6,2.2,x)*.03:ss(-1.45,-2.42,x)*.20+ss(-.6,-2.2,x)*.03;return w-a;}
static int mat;
static double body(V p){double z=fabs(p.z);
 double d=poly((const double(*)[2])BP,nb,p.x,p.y);
 double s=(z-plan(p.x,hw(p.y)))*.82; d=smax(d,s,.13);
 double g=poly((const double(*)[2])GP,ng,p.x,p.y);
 double gw=.80-.30*(p.y-1.08)-(p.x>.1?ss(.1,1.2,p.x)*.13:0)-(p.x<-1.3?ss(-1.3,-2.2,p.x)*.10:0);
 g=smax(g,(z-gw)*.92,.11);
 d=smin(d,g,.035);
 for(int i=0;i<2;i++){double r=hypot(p.x-WX[i],p.y-WR);
  double fl=fmax(fabs(r-.435)-.045,z-.948);fl=fmax(fl,.70-z);fl=fmax(fl,.2-p.y); d=smin(d,fl,.05);
  double c=fmax(r-.415,.52-z);d=smax(d,-c,.015);}
 // mirror
 V m=v((p.x-.72)/1.0,p.y-1.13,z-1.0);double e=sqrt(m.x*m.x/(.09*.09)+m.y*m.y/(.065*.065)+m.z*m.z/(.11*.11));d=smin(d,(e-1)*.06,.03);
 return d;}
static double wheel(V p,int*mm){double best=9;for(int i=0;i<2;i++){double z=fabs(p.z)-.80;double x=p.x-WX[i],y=p.y-WR;double r=hypot(x,y);
 double t=hypot(fmax(fabs(r-.30)-.035,0),fmax(fabs(z)-.085,0))-.028; if(t<best){best=t;*mm=2;}
 double rim=fmax(fabs(r-.262)-.010,fabs(z-.02)-.085);if(rim<best){best=rim;*mm=3;}
 double a=atan2(y,x)+.3;double k=2*M_PI/5;double aa=fabs(a-k*floor(a/k+.5));double off=fabs(r*sin(aa)-.028-.05*r)-.013;
 double sp=fmax(fmax(off,r-.265),fabs(z-.055+.05*(1-r/.26))-.018);sp=fmax(sp,-r*cos(aa)+.0);if(sp<best){best=sp;*mm=3;}
 double hub=fmax(r-.058,fabs(z-.03)-.03);if(hub<best){best=hub;*mm=3;}
 double back=fmax(r-.262,fabs(z+.05)-.02);if(back<best){best=back;*mm=4;}}
 return best;}
static double map(V p){double d=body(p);mat=1;int m;double w=wheel(p,&m)*.9;if(w<d){d=w;mat=m;}return d;}
int main(int c,char**a){int W=atoi(a[1]),H=atoi(a[2]);double az=atof(a[3])*M_PI/180,el=atof(a[4])*M_PI/180,fov=atof(a[5]),cx=atof(a[6]),cy=atof(a[7]);
 nb=spl(B0,16,BP);ng=spl(G0,11,GP);
 double R=11;V t=v(cx,cy,0);V ro=A(t,v(R*cos(el)*sin(az),R*sin(el),R*cos(el)*cos(az)));V f=N(S(t,ro)),r=N(X(f,v(0,1,0))),u=X(r,f);
 float*o=calloc(W*H*8,4);
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){double acc[4]={0};
  for(int s=0;s<4;s++){double sx=(i+.25+.5*(s&1)-W*.5)/(W*.5)*fov,sy=-(j+.25+.5*(s>>1)-H*.5)/(W*.5)*fov;
   V rd=N(A(f,A(M(r,sx),M(u,sy))));double T=6;int hit=0;V p;
   for(int k=0;k<260&&T<18;k++){p=A(ro,M(rd,T));double d=map(p);if(d<.0006){hit=1;break;}T+=d*.8;}
   int m=0;V n;double lum=0,U=0,w=0;
   if(!hit){ // ground
     if(rd.y<0){double tg=-ro.y/rd.y;p=A(ro,M(rd,tg));double occ=1,q=0;for(int k=1;k<6;k++){double h=.09*k;q+=fmax(0,h-map(v(p.x,h,p.z)))/k;}occ=exp(-3*q);
      double fall=exp(-(p.x*p.x/7.0+p.z*p.z/3.0));lum=.10*fall*occ;U=.5;w=.10*fall*occ;}
   }else{map(p);m=mat;double e=.0012;int ms=m;
    n=N(v(map(A(p,v(e,0,0)))-map(S(p,v(e,0,0))),map(A(p,v(0,e,0)))-map(S(p,v(0,e,0))),map(A(p,v(0,0,e)))-map(S(p,v(0,0,e)))));m=ms;
    double z=fabs(p.z);
    // glass
    int glass=0;if(m==1&&p.y>1.135){double gw=.80-.30*(p.y-1.08);int side=n.z>.55;
      if(side&&p.y<1.545&&poly((const double(*)[2])GP,ng,p.x,p.y)<-.075&&fabs(p.x+.52)>.035&&fabs(p.x+1.52+.35*(p.y-1.3))>.035)glass=1;
      if(n.x>.35&&n.z<.6&&p.y<1.56&&z<.70)glass=1;}
    if(p.y>1.05&&p.y<1.2&&z>.9)glass=0;
    int dark=0; if(m==1&&n.x>.4&&p.x>1.9){if(p.y>.50&&p.y<.80&&z<.50)dark=1;if(p.y<.44)dark=1;}
    int lamp=0; if(m==1&&p.x>1.72&&p.y>.835&&p.y<.885&&z>.50)lamp=1; 
    if(m==1&&(hypot(p.x-WX[0],p.y-WR)<.475||hypot(p.x-WX[1],p.y-WR)<.475||p.y<.36))dark|=2;
    double gap=0;if(m==1&&!glass&&n.z>.4&&p.y>.38&&p.y<1.14){double xs[3]={.80,-.50,-1.33+.0};xs[2]=-1.42+.0;for(int q=0;q<2;q++)gap=fmax(gap,exp(-pow((p.x-xs[q])/.010,2)));
       double rr=hypot(p.x-WX[1],p.y-WR); }
    if(m==1&&p.x>1.0&&p.x<2.2&&n.y>.3){gap=fmax(gap,.8*exp(-pow((z-(.80-ss(1.2,2.2,p.x)*.15))/.012,2)));}
    V R2=S(rd,M(n,2*D(rd,n)));double ndv=fmax(0,-D(rd,n));double fr=.05+.95*pow(1-ndv,5);
    double ao=1;{double q=0;for(int k=1;k<=5;k++){double h=.05*k;q+=(h-map(A(p,M(n,h))))/k;}ao=cl(1-1.6*q,0,1);}
    // environment: overhead soft box plus horizon
    double top=ss(.50,.80,R2.y)*(1-.55*ss(.93,1,R2.y));double hor=exp(-pow((R2.y-.10)/.10,2))*.35;double floor_=R2.y<0?.05:0;
    double env=top+hor+floor_;
    double refl=glass?(.10+fr):m==1?(.38+.62*fr):m==3?.75:m==2?.05:.02;
    double diff=m==1&&!glass?.05*fmax(0,n.y):m==2?.035*fmax(0,n.y+.3)+.02:0; if(dark&1)refl*=.12;if(dark&2)refl*=.35;
    lum=(refl*env+diff)*ao; lum*=1-.85*gap; 
    if(dark&1&&p.y>.5){double g=fabs(sin(p.y*70));lum+=.05*(g>.8);}
    if(lamp)lum=1.;
    if(m==3)lum+=.10*ao;
    double px; if(R2.z>.05&&R2.z>R2.y*.6)px=p.x+R2.x/R2.z*4.5;else if(R2.y>.05)px=p.x+R2.x/R2.y*3.2;else px=p.x;
    U=cl((px+9)/24,0,1);w=(glass?.30:m==1?.75:m==3?.8:m==2?.08:.0)*ao*((dark&1)?.15:(dark&2)?.3:1)*(1-.8*gap)*(R2.y>-.25?1:.25);
   }
   acc[0]+=lum;acc[1]+=U*(w+1e-6);acc[2]+=w;acc[3]+=hit;}
  o[(j*W+i)*4]=acc[0]/4;o[(j*W+i)*4+1]=acc[1]/(acc[2]+4e-6);o[(j*W+i)*4+2]=acc[2]/4;o[(j*W+i)*4+3]=acc[3]/4;}
 fwrite(o,4,W*H*4,stdout);}
