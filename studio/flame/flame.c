// 3D buoyant diffusion-flame solver (MAC grid, MacCormack advection, SOR pressure).
// Fuel mixture fraction Z is burned on the stoichiometric sheet; the soot sheet is what glows.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <omp.h>
typedef float F;
static int NX,NY,NZ,SX,SY; static size_t NT;
#define I(x,y,z) ((size_t)(x)+(size_t)SX*((size_t)(y)+(size_t)SY*(size_t)(z)))
static F *u,*v,*w,*u1,*v1,*w1,*Z,*Z1,*Z2,*p,*dv,*T1,*T2,*T3;
static inline F cl(F a,F lo,F hi){return a<lo?lo:(a>hi?hi:a);}
static inline F tri(const F*f,F x,F y,F z,int nx,int ny,int nz){
  x=cl(x,0,nx-1.001f);y=cl(y,0,ny-1.001f);z=cl(z,0,nz-1.001f);
  int i=(int)x,j=(int)y,k=(int)z;F a=x-i,b=y-j,c=z-k;size_t q=I(i,j,k);size_t dz=(size_t)SX*SY;
  F c00=f[q]+(f[q+1]-f[q])*a,c10=f[q+SX]+(f[q+SX+1]-f[q+SX])*a;
  F c01=f[q+dz]+(f[q+dz+1]-f[q+dz])*a,c11=f[q+dz+SX]+(f[q+dz+SX+1]-f[q+dz+SX])*a;
  F c0=c00+(c10-c00)*b,c1=c01+(c11-c01)*b;return c0+(c1-c0)*c;}
static inline void minmax(const F*f,F x,F y,F z,int nx,int ny,int nz,F*lo,F*hi){
  x=cl(x,0,nx-1.001f);y=cl(y,0,ny-1.001f);z=cl(z,0,nz-1.001f);
  size_t q=I((int)x,(int)y,(int)z),dz=(size_t)SX*SY;F a=1e9f,b=-1e9f;
  for(int k=0;k<2;k++)for(int j=0;j<2;j++)for(int i=0;i<2;i++){F t=f[q+i+j*SX+k*dz];if(t<a)a=t;if(t>b)b=t;}*lo=a;*hi=b;}
// velocity sampled at cell-centred coordinates
static inline void vel(F x,F y,F z,F*a,F*b,F*c){*a=tri(u,x+.5f,y,z,NX+1,NY,NZ);*b=tri(v,x,y+.5f,z,NX,NY+1,NZ);*c=tri(w,x,y,z+.5f,NX,NY,NZ+1);}
static void trace(F x,F y,F z,F dt,F*ox,F*oy,F*oz){F a,b,c;vel(x,y,z,&a,&b,&c);F a2,b2,c2;vel(x-.5f*dt*a,y-.5f*dt*b,z-.5f*dt*c,&a2,&b2,&c2);*ox=x-dt*a2;*oy=y-dt*b2;*oz=z-dt*c2;}
static F *Dx,*Dy,*Dz,*Ex,*Ey,*Ez;
static void traces(F dt){
  #pragma omp parallel for schedule(static)
  for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){F a,b,c;size_t q=I(i,j,k);
    trace(i,j,k,dt,&a,&b,&c);Dx[q]=a-i;Dy[q]=b-j;Dz[q]=c-k;
    F ua=.5f*(u[q]+u[q+1]),va=.5f*(v[q]+v[q+SX]),wa=.5f*(w[q]+w[q+(size_t)SX*SY]);
    F a2,b2,c2;vel(i+.5f*dt*ua,j+.5f*dt*va,k+.5f*dt*wa,&a2,&b2,&c2);Ex[q]=dt*a2;Ey[q]=dt*b2;Ez[q]=dt*c2;}
}
static void advect(const F*f,F*out,int ax,F mc){
  int nx=NX+(ax==0),ny=NY+(ax==1),nz=NZ+(ax==2);size_t st=ax==0?1:ax==1?(size_t)SX:(size_t)SX*SY;
  #pragma omp parallel for schedule(static)
  for(int k=0;k<nz;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){size_t q=I(i,j,k),q0=q,q1=q;
    if(ax==0){if(i>0)q0=q-1;else q0=q;if(i==NX)q1=q0;}else if(ax==1){if(j>0)q0=q-st;if(j==NY)q1=q0;}else if(ax==2){if(k>0)q0=q-st;if(k==NZ)q1=q0;}
    T1[q]=tri(f,i+.5f*(Dx[q0]+Dx[q1]),j+.5f*(Dy[q0]+Dy[q1]),k+.5f*(Dz[q0]+Dz[q1]),nx,ny,nz);}
  if(mc<=0){memcpy(out,T1,NT*sizeof(F));return;}
  #pragma omp parallel for schedule(static)
  for(int k=0;k<nz;k++)for(int j=0;j<ny;j++)for(int i=0;i<nx;i++){size_t q=I(i,j,k),q0=q,q1=q;
    if(ax==0){if(i>0)q0=q-1;if(i==NX)q1=q0;}else if(ax==1){if(j>0)q0=q-st;if(j==NY)q1=q0;}else if(ax==2){if(k>0)q0=q-st;if(k==NZ)q1=q0;}
    F back=tri(T1,i+.5f*(Ex[q0]+Ex[q1]),j+.5f*(Ey[q0]+Ey[q1]),k+.5f*(Ez[q0]+Ez[q1]),nx,ny,nz);
    F lo,hi;minmax(f,i+.5f*(Dx[q0]+Dx[q1]),j+.5f*(Dy[q0]+Dy[q1]),k+.5f*(Dz[q0]+Dz[q1]),nx,ny,nz,&lo,&hi);
    out[q]=cl(T1[q]+.5f*mc*(f[q]-back),lo,hi);}
}
static F hash(int n){n=(n<<13)^n;return 1.f-((n*(n*n*15731+789221)+1376312589)&0x7fffffff)/1073741824.f;}
static F noise1(F t,int s){int i=(int)floorf(t);F f=t-i;f=f*f*(3-2*f);return hash(i*57+s*131)*(1-f)+hash((i+1)*57+s*131)*f;}
int main(int argc,char**argv){
  NX=NZ=atoi(argv[1]);NY=atoi(argv[2]);int warm=atoi(argv[3]),frames=atoi(argv[4]),sub=atoi(argv[5]);const char*out=argv[6];
  F B=atof(argv[7]),r0=atof(argv[8]),v0=atof(argv[9]),decay=atof(argv[10]),conf=atof(argv[11]),turb=atof(argv[12]),dtS=atof(argv[13]);
  SX=NX+2;SY=NY+2;NT=(size_t)SX*SY*(NZ+2);
  F**all[]={&u,&v,&w,&u1,&v1,&w1,&Z,&Z1,&Z2,&p,&dv,&T1,&T2,&T3,&Dx,&Dy,&Dz,&Ex,&Ey,&Ez};for(int i=0;i<20;i++)*all[i]=(F*)calloc(NT,sizeof(F));
  F N=NX;                       // cells per unit width
  F dt=dtS;                     // seconds; velocities stored in cells/second
  F Zs=.22f;                    // stoichiometric mixture
  FILE*fo=fopen(out,"wb");unsigned char*row=malloc((size_t)NX*NY*NZ*2);
  double t0=omp_get_wtime();
  for(int s=0;s<warm+frames*sub;s++){F t=s*dt;
    // forces
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=1;j<NY;j++)for(int i=0;i<NX;i++){F z=.5f*(Z[I(i,j-1,k)]+Z[I(i,j,k)]);F T=z<Zs?z/Zs:(1.f-.55f*(z-Zs)/(1-Zs));v[I(i,j,k)]+=dt*B*N*T;}
    // vorticity confinement (cell centred curl)
    if(conf>0){
      #pragma omp parallel for schedule(static)
      for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)for(int i=1;i<NX-1;i++){
        #define UC(a,b,c) (.5f*(u[I(a,b,c)]+u[I((a)+1,b,c)]))
        #define VC(a,b,c) (.5f*(v[I(a,b,c)]+v[I(a,(b)+1,c)]))
        #define WC(a,b,c) (.5f*(w[I(a,b,c)]+w[I(a,b,(c)+1)]))
        F wx=.5f*((WC(i,j+1,k)-WC(i,j-1,k))-(VC(i,j,k+1)-VC(i,j,k-1)));
        F wy=.5f*((UC(i,j,k+1)-UC(i,j,k-1))-(WC(i+1,j,k)-WC(i-1,j,k)));
        F wz=.5f*((VC(i+1,j,k)-VC(i-1,j,k))-(UC(i,j+1,k)-UC(i,j-1,k)));
        size_t q=I(i,j,k);u1[q]=wx;v1[q]=wy;w1[q]=wz;T2[q]=sqrtf(wx*wx+wy*wy+wz*wz);}
      #pragma omp parallel for schedule(static)
      for(int k=2;k<NZ-2;k++)for(int j=2;j<NY-2;j++)for(int i=2;i<NX-2;i++){size_t q=I(i,j,k);
        F gx=T2[q+1]-T2[q-1],gy=T2[q+SX]-T2[q-SX],gz=T2[q+(size_t)SX*SY]-T2[q-(size_t)SX*SY];F l=1.f/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-3f);gx*=l;gy*=l;gz*=l;
        F m=cl(Z[q]*3.f,0,1);
        u[q]+=dt*conf*m*(gy*w1[q]-gz*v1[q]);v[q]+=dt*conf*m*(gz*u1[q]-gx*w1[q]);w[q]+=dt*conf*m*(gx*v1[q]-gy*u1[q]);}
    }
    // burner
    F cx=NX*.5f-.5f+N*.012f*noise1(t*1.7f,1),cz=NZ*.5f-.5f+N*.012f*noise1(t*1.9f,2);
    for(int k=0;k<NZ;k++)for(int j=0;j<4;j++)for(int i=0;i<NX;i++){F x=(i-cx)/N,z=(k-cz)/N,r=sqrtf(x*x+z*z),a=atan2f(z,x);
      F rr=r0*(1+.05f*sinf(3*a+t*1.7f)+.03f*sinf(5*a-t*2.3f)+.05f*noise1(t*2.f,3));F m=cl((rr-r)*N/3.f+.5f,0,1);size_t q=I(i,j,k);
      if(j<3){Z[q]=Z[q]*(1-m)+m;}
      if(j<=2){v[I(i,j,k)]=v[I(i,j,k)]*(1-m)+m*N*v0*(1+.18f*noise1(t*3.1f,4)+.12f*sinf(a*2+t*3)*r/r0);}
      if(m>0&&j<=2){u[q]+=dt*N*turb*noise1(t*6+a*1.3f,5);w[q]+=dt*N*turb*noise1(t*6+a*1.7f,6);}}
    // advect
    traces(dt);advect(u,u1,0,.9f);advect(v,v1,1,.9f);advect(w,w1,2,.9f);advect(Z,Z1,3,1.f);
    F*tt;tt=u;u=u1;u1=tt;tt=v;v=v1;v1=tt;tt=w;w=w1;w1=tt;tt=Z;Z=Z1;Z1=tt;
    // dilution, slight diffusion, side damping
    #pragma omp parallel for schedule(static)
    for(int k=1;k<NZ-1;k++)for(int j=1;j<NY-1;j++)for(int i=1;i<NX-1;i++){size_t q=I(i,j,k),dz=(size_t)SX*SY;F h=(F)j/NX;
      F l=Z[q+1]+Z[q-1]+Z[q+SX]+Z[q-SX]+Z[q+dz]+Z[q-dz]-6*Z[q];Z1[q]=cl((Z[q]+.012f*l)*(1-dt*decay*(.45f+.75f*h)),0,1);}
    tt=Z;Z=Z1;Z1=tt;
    // projection
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++){ if(j==0)for(int i=0;i<NX;i++){size_t q=I(i,0,k);if(Z[q]<.5f)v[q]=0;}
      for(int i=0;i<NX;i++){size_t q=I(i,j,k);F z=Z[q];F burn=expf(-(z-Zs)*(z-Zs)*140.f);dv[q]=(u[q+1]-u[q]+v[q+SX]-v[q]+w[q+(size_t)SX*SY]-w[q])-burn*1.6f;}}
    F om=1.86f;int iters=s<20?90:34;
    for(int it=0;it<iters;it++)for(int c=0;c<2;c++){
      #pragma omp parallel for schedule(static)
      for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=(j+k+c)&1;i<NX;i+=2){size_t q=I(i,j,k),dz=(size_t)SX*SY;
        F s1=0;F n=6; // open sides and top (p=0), solid floor
        s1+=i>0?p[q-1]:0;s1+=i<NX-1?p[q+1]:0;s1+=k>0?p[q-dz]:0;s1+=k<NZ-1?p[q+dz]:0;s1+=j<NY-1?p[q+SX]:0;if(j>0)s1+=p[q-SX];else n=5;
        p[q]+=om*((s1-dv[q])/n-p[q]);}}
    #pragma omp parallel for schedule(static)
    for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t q=I(i,j,k),dz=(size_t)SX*SY;F P=p[q];
      u[q]-=P-(i>0?p[q-1]:0);if(i==NX-1)u[q+1]-=0-P;
      if(j>0)v[q]-=P-p[q-SX];if(j==NY-1)v[q+SX]-=0-P;
      w[q]-=P-(k>0?p[q-dz]:0);if(k==NZ-1)w[q+dz]-=0-P;}
    if(s>=warm&&(s-warm)%sub==0){size_t n=0;F mv=0;
      for(int k=0;k<NZ;k++)for(int j=0;j<NY;j++)for(int i=0;i<NX;i++){size_t q=I(i,j,k);row[n++]=(unsigned char)(cl(Z[q],0,1)*255+.5f);}
      // projected velocity (x,y) weighted by glow, quarter resolution, as float
      fwrite(row,1,n,fo);int qx=NX/4,qy=NY/4;float*m=calloc((size_t)qx*qy*3,4);
      for(int k=0;k<NZ;k++)for(int j=0;j<qy*4;j++)for(int i=0;i<qx*4;i++){size_t q=I(i,j,k);F e=expf(-(Z[q]-.33f)*(Z[q]-.33f)*60.f)*(Z[q]>.05f);size_t o=((size_t)(j/4)*qx+i/4)*3;m[o]+=e*u[q];m[o+1]+=e*v[q];m[o+2]+=e;if(v[q]>mv)mv=v[q];}
      fwrite(m,4,(size_t)qx*qy*3,fo);free(m);
      if((s-warm)/sub%16==0){fprintf(stderr,"frame %d vmax %.2f W/s  %.1fs\n",(s-warm)/sub,mv/N,omp_get_wtime()-t0);}}
    else if(s%60==0){F mv=0,mz=0;int top=0;for(size_t q=0;q<NT;q++)if(v[q]>mv)mv=v[q];for(int j=0;j<NY;j++)if(Z[I(NX/2,j,NZ/2)]>Zs)top=j;fprintf(stderr,"step %d vmax %.2f W/s top %.2f W %.1fs\n",s,mv/N,(F)top/N,omp_get_wtime()-t0);}
  }
  fclose(fo);return 0;}
