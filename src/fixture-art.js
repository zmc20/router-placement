'use strict';
// Lightweight vector symbols in metres. All local coordinates run from 0 to 1.
// Input p is the top-left of the FINAL footprint, after quarter-turn rotation.
const FixtureArt=(()=>{
 const tau=2*Math.PI;
 function draw(c,item,p,k,{selected=false,heat=false}={}){
  const angle=item.angle||0,swap=angle%180===90;
  const w=(swap?item.h:item.w)*k,h=(swap?item.w:item.h)*k,side=Math.min(w,h);
  if(!(side>0))return;
  const weight=Math.min(2.5,Math.max(.75,(w+h)/158));
  const edge=selected?'#105dc9':heat?'#173d4aa1':'#536c7b';
  const faint=selected?'#1965b8ad':heat?'#1d414c74':'#8095a1';
  const body=heat?'#ffffff32':'#f8fafb',blue=heat?'#dceef44d':'#d8e7ee';
  const glass=heat?'#b4e9f54d':'#c7e6ec',soft=heat?'#f2faff61':'#ebf2f5';
  const timber=heat?'#fff2df40':'#eddfc8',wood=heat?'#eddfc933':'#f8f0e3';
  const metal=heat?'#d6e5f037':'#d7dee5',black=heat?'#2444516c':'#52687b';
  const leaf=heat?'#bfead834':'#b7ddce',water=heat?'#c2eefa52':'#b7e2ef';
  c.save();
  c.translate(p.x+item.w*k*.5,p.y+item.h*k*.5);
  if(angle)c.rotate(angle*Math.PI/180);
  c.translate(-w*.5,-h*.5);
  c.lineCap='round';c.lineJoin='round';
  function paint(fill,stroke,width=1){
   if(fill){c.fillStyle=fill;c.fill()}
   if(stroke){c.lineWidth=weight*width;c.strokeStyle=stroke;c.stroke()}
  }
  function box(x,y,a,b,fill=body,r=.045,stroke=edge,n=1){
   c.beginPath();
   if(c.roundRect)c.roundRect(x*w,y*h,a*w,b*h,Math.min(r*side,w*a/2,h*b/2));
   else c.rect(x*w,y*h,a*w,b*h);
   paint(fill,stroke,n);
  }
  function line(x,y,X,Y,col=faint,n=1){
   c.beginPath();c.moveTo(x*w,y*h);c.lineTo(X*w,Y*h);paint(null,col,n);
  }
  function shape(points,fill,stroke=edge,n=1){
   c.beginPath();c.moveTo(points[0]*w,points[1]*h);
   for(let i=2;i<points.length;i+=2)c.lineTo(points[i]*w,points[i+1]*h);
   c.closePath();paint(fill,stroke,n);
  }
  function dot(x,y,r,fill=body,col=edge,n=1){
   c.beginPath();c.arc(x*w,y*h,r*side,0,tau);paint(fill,col,n);
  }
  function stripe(x,y,a,b,count,col=faint){
   for(let i=0;i<count;i++)line(x+i*a/(count-1),y,x+i*a/(count-1),y+b,col,.86);
  }
  function grille(x,y,a,b,count,col=faint){
   for(let i=0;i<count;i++)line(x,y+i*b/(count-1),x+a,y+i*b/(count-1),col,.86);
  }
  function pillow(x,y,a,b){box(x,y,a,b,body,.055,faint);line(x+.08*a,y+.18*b,x+.11*a,y+.30*b,faint,.7)}
  const detail=side>18;
  if(side<5&&Math.max(w,h)<17){box(0,0,1,1,body,.08,faint);c.restore();return}
  switch(item.kind){
   case 'bed':
   case 'single':
   case 'bunk':{
    const bunk=item.kind==='bunk';
    box(0,0,1,1,bunk?metal:timber,.038);
    box(.035,.055,.93,.91,body,.055,faint);
    if(item.kind==='bed'){pillow(.105,.094,.352,.168);pillow(.543,.094,.352,.168)}
    else pillow(.16,.087,.68,.153);
    box(.03,.296,.94,.68,blue,.042);
    box(.022,.287,.956,.087,soft,.027,faint);
    if(detail){
     line(.09,.878,.165,.823);line(.91,.911,.823,.854);
     line(.106,.928,.175,.928);
    }
    if(bunk){box(.81,.54,.19,.39,metal,.025);grille(.823,.58,.166,.32,4,edge)}
    break;
   }
   case 'closet':
   case 'metal':{
    const count=item.kind==='closet'?3:2;
    box(0,0,1,1,count===3?wood:metal,.03);
    for(let i=0;i<count;i++){
     const x=i/count,a=1/count;
     if(i)line(x,0,x,1,edge);
     if(detail){line(x+.04*a,.12,x+.5*a,.78);line(x+.96*a,.12,x+.5*a,.78)}
     line(x+.36*a,.87,x+.64*a,.87,edge,1.3);
    }
    break;
   }
   case 'desk':
   case 'workbench':
    box(0,0,1,1,timber,.052);
    if(item.kind==='desk'){
     box(.375,.15,.25,.23,blue,.04,faint);
     box(.19,.13,.62,.096,black,.028,edge);
     box(.273,.594,.445,.186,body,.028);
     if(detail)grille(.315,.66,.36,.044,2);
     box(.795,.59,.082,.185,soft,.062,faint);
    }else{
     box(.05,.105,.32,.68,body,.035,faint);stripe(.52,.08,.305,.43,4);
     box(.58,.61,.31,.22,metal,.03);
    }
    break;
   case 'bookshelf':
   case 'shelf':{
    const books=item.kind==='bookshelf';
    box(0,0,1,1,books?wood:metal,.012);
    const count=books?10:4;
    if(detail)for(let i=0;i<count;i++){
     const offset=books ? .06*(i%3) : 0;
     box(.025+i*.95/count,.09+offset,.91/count,.74-offset,i%3?body:blue,.01,faint,.75);
    }
    else stripe(.25,.1,.5,.8,3);
    line(.024,.9,.976,.9);break;
   }
   case 'mirror':
   case 'glass':
    box(0,0,1,1,glass,.095);
    line(.07,.66,.93,.66,faint,.9);
    line(.23,.76,.29,.21,body,2);line(.31,.76,.37,.21,body,2);
    break;
   case 'sofa':
   case 'chair':{
    const count=item.kind==='sofa'?3:1;
    box(.012,.012,.976,.943,blue,.125);
    for(let i=0;i<count;i++){
     box(.105+i*.79/count,.22,.79/count,.745,soft,.082,faint);
     box(.105+i*.79/count,.045,.79/count,.27,body,.068,faint);
    }
    for(const x of [.005,.886])box(x,.094,.109,.849,blue,.072);
    break;
   }
   case 'table':
    box(0,0,1,1,wood,.17);
    if(detail){
     box(.1,.2,.28,.45,body,.035,faint);line(.155,.295,.272,.295);
     dot(.76,.445,.131,soft,faint);dot(.76,.445,.087,timber,faint);
    }
    break;
   case 'tv':
    box(0,0,1,1,timber,.07);
    box(.31,.355,.38,.47,metal,.04,faint);
    box(.068,.242,.864,.208,black,.04);
    if(detail){line(.102,.326,.63,.326,soft,.86);line(.173,.925,.83,.925,faint)}
    break;
   case 'dining':
    for(const x of [.234,.572]){
     box(x,0,.196,.232,soft,.06);box(x,.768,.196,.232,soft,.06);
    }
    for(const x of [0,.821])box(x,.356,.179,.288,soft,.072);
    box(.133,.175,.734,.65,wood,.086);
    if(detail){
     for(const x of [.33,.67])for(const y of [.316,.684])dot(x,y,.063,body,faint,.8);
     dot(.5,.5,.072,leaf,faint);
    }
    break;
   case 'piano':
    box(0,0,1,1,metal,.07);
    box(.043,.546,.914,.41,body,.03);
    stripe(.096,.557,.808,.38,detail?16:8);
    if(detail)for(const i of [1,2,4,5,6,8,9,11,12,13])box(.096+.808*i/15-.011,.55,.021,.216,black,.015,null);
    line(.16,.17,.84,.17,edge,1.2);
    break;
   case 'plant':
    dot(.5,.5,.253,timber);
    for(let i=0;i<8;i++){
     const a=i*tau/8+.12,r=i%2?.41:.49;
     const v=(x,y)=>[(.5+x*Math.cos(a)-y*Math.sin(a))*w,(.5+x*Math.sin(a)+y*Math.cos(a))*h];
     c.beginPath();c.moveTo(...v(0,0));
     c.bezierCurveTo(...v(.09,-.126),...v(.32,-.155),...v(r,0));
     c.bezierCurveTo(...v(.32,.144),...v(.095,.143),...v(0,0));
     paint(i%2?leaf:heat?'#7cbca253':'#87c3ae',edge,.85);
     if(detail){
      c.beginPath();c.moveTo(...v(.06,0));c.lineTo(...v(r*.65,0));paint(null,faint,.7);
     }
    }
    dot(.5,.5,.068,leaf,faint);break;
   case 'aquarium':
    box(0,0,1,1,metal,.09);box(.045,.088,.91,.824,water,.08);
    shape([.21,.39,.27,.265,.37,.257,.46,.4,.37,.535,.28,.53],wood,faint);
    shape([.43,.396,.53,.249,.53,.548],timber,faint);
    dot(.732,.612,.077,body,faint);dot(.817,.39,.049,body,faint);
    break;
   case 'clutter':{
    // Taped boxes of different sizes, with a smaller bundle next to them.
    box(0,0,.54,1,timber,.04);
    box(.57,0,.43,.48,wood,.04);
    box(.57,.52,.43,.48,blue,.08);
    line(0,.5,.54,.5,edge);
    line(.785,0,.785,.48,edge);
    if(detail){
     box(.22,.01,.1,.98,soft,.01,faint,.75);
     box(.59,.185,.39,.11,timber,.01,faint,.75);
     box(.06,.12,.105,.17,body,.015,faint,.8);
     line(.64,.62,.93,.9,faint);line(.64,.9,.93,.62,faint);
    }
    break;
   }
   case 'counter':
    box(0,0,1,1,wood,.04);
    box(.054,.125,.38,.704,glass,.115);
    dot(.255,.532,.067,metal,faint);
    line(.249,.028,.249,.289,edge,1.5);
    box(.564,.122,.39,.726,metal,.04,faint);
    for(const x of [.67,.856]){dot(x,.49,.173,body);if(detail)dot(x,.49,.092,metal,faint)}
    break;
   case 'fridge':
    box(0,0,1,1,blue,.112);line(.045,.735,.955,.735,edge);
    line(.5,.74,.5,1,edge);line(.25,.88,.427,.88,edge,1.6);line(.573,.88,.75,.88,edge,1.6);
    if(detail){
     for(const v of [0,1,2]){
      const x=.17*Math.cos(v*Math.PI/3),y=.17*Math.sin(v*Math.PI/3);
      line(.5-x,.373-y,.5+x,.373+y);
     }
    }
    break;
   case 'washer':
   case 'tank':
    box(0,0,1,1,blue,.14);
    if(item.kind==='washer'){
     dot(.5,.57,.333,body);dot(.5,.57,.24,glass,faint);
     dot(.76,.116,.052,metal,faint);line(.113,.116,.368,.116,edge,1.8);
    }else{dot(.5,.5,.408,water);dot(.5,.5,.16,metal);line(.464,.5,.536,.5)}
    break;
   case 'microwave':
   case 'oven':
   case 'appliance':
    box(0,0,1,1,metal,.077);
    if(item.kind==='oven'){
     box(.11,.24,.78,.65,black,.063);line(.206,.356,.788,.356,body,1.6);
     for(const x of [.185,.814])dot(x,.121,.053,soft,edge);
    }else if(item.kind==='microwave'){
     box(.071,.11,.626,.78,glass,.064);
     dot(.836,.638,.1,body);grille(.77,.212,.132,.154,detail?3:2);
    }else{
     box(.147,.137,.7,.718,soft,.053,faint);
     grille(.229,.233,.54,.31,detail?4:2);dot(.689,.715,.048,black,edge);
    }
    break;
   case 'ac':
    box(0,0,1,1,soft,.19);grille(.172,.16,.666,.368,detail?4:2);
    box(.16,.69,.68,.13,black,.05);
    break;
   case 'bath':
    box(0,0,1,1,body,.292);
    box(.107,.069,.786,.863,glass,.337,faint);
    dot(.5,.77,.066,metal,faint);
    line(.5,.008,.5,.116,edge,1.8);
    break;
   case 'shower':
    box(0,0,1,1,glass,.068);
    box(.068,.068,.864,.864,body,.062,faint);
    for(const x of [.082,.918])for(const y of [.082,.918])line(x,y,.5,.5);
    dot(.5,.5,.073,metal,edge);
    break;
   case 'sink':
    box(0,0,1,1,body,.125);
    box(.125,.202,.75,.658,glass,.26,faint);
    dot(.5,.644,.052,metal,faint);line(.5,.051,.5,.342,edge,1.65);
    break;
   case 'toilet':
    box(.111,.145,.778,.855,body,.37);
    box(.214,.306,.572,.558,glass,.282,faint);
    box(0,0,1,.26,soft,.081);
    dot(.5,.137,.058,metal,faint);
    break;
   case 'stairs':{
    box(0,0,1,1,body,.016);
    const t=Math.max(4,Math.min(15,Math.round(h/8)));
    grille(.012,1/t,.976,(t-2)/t,t-1);
    line(.5,.893,.5,.126,edge,1.65);
    line(.3,.289,.5,.126,edge,1.54);line(.7,.289,.5,.126,edge,1.54);
    break;
   }
   case 'lift':
    box(0,0,1,1,metal,.012,edge,1.6);box(.09,.08,.82,.76,soft,.02);
    line(.5,.85,.5,1,edge);line(.13,.92,.87,.92,edge);
    for(const x of [.36,.64]){
     const y=x<.5?.28:.63,b=x<.5?.135:-.135;
     line(x,y,x,y+2.5*b,edge,1.5);line(x-.09,y+b,x,y,edge,1.5);line(x+.09,y+b,x,y,edge,1.5);
    }
    break;
   case 'custom':
    box(0,0,1,1,blue,.09);box(.18,.18,.64,.64,body,.12,faint);
    line(.34,.5,.66,.5,edge,1.6);line(.5,.34,.5,.66,edge,1.6);
    break;
   case 'pillar':
   case 'shaft':
    box(0,0,1,1,item.kind==='pillar'?black:blue,.006);
    if(item.kind==='pillar'){
     for(const t of [.25,.5,.75,1]){line(0,t,t,0,body,.85);if(t<1)line(1,1-t,1-t,1,body,.85)}
    }else{
     line(.05,.05,.95,.95,edge);line(.05,.95,.95,.05,edge);
     box(.338,.338,.324,.324,metal,.026,edge);
    }
    break;
   case 'screen':
    box(0,0,1,1,timber,.05);stripe(.11,0,.78,1,9);
    break;
   case 'rack':
   case 'box':
    box(0,0,1,1,metal,.058);
    if(item.kind==='box'){
     stripe(.12,.19,.62,.619,6);dot(.888,.51,.081,black,faint);
    }else{
     for(let i=0;i<4;i++){
      const y=.08+.218*i;
      box(.094,y,.812,.16,soft,.033,faint);
      line(.17,y+.077,.545,y+.077);dot(.81,y+.078,.029,black,faint);
     }
    }
    break;
   case 'car':
    for(const x of [0,.87])for(const y of [.126,.724])box(x,y,.13,.148,black,.04);
    box(.052,0,.896,1,blue,.188);
    shape([.115,.226,.881,.226,.765,.369,.235,.369],glass);
    shape([.134,.817,.866,.817,.748,.693,.252,.693],glass);
    for(const x of [.103,.81])box(x,.329,.087,.373,glass,.043,faint);
    for(const x of [.16,.65]){box(x,.043,.19,.027,body,.02,faint);box(x,.933,.19,.028,timber,.02,faint)}
    box(.247,.382,.506,.287,soft,.056,faint);break;
   default: box(0,0,1,1);
  }
  c.restore();
 }
 return {draw};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FixtureArt;
