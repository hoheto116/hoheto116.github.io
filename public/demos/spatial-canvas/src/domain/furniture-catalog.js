// Generic, editable proxies — dimensions are starting assumptions, not product facts.
export const furnitureCategories = [
  { id: 'basic', label: '基本' }, { id: 'living', label: 'リビング' },
  { id: 'storage', label: '収納' }, { id: 'appliance', label: '家電・照明' },
];
export const furnitureCatalog = [
  ['desk','デスク',1200,600,720,'#bc8d64','wood',['basic']],
  ['chair','椅子',500,550,850,'#b8aa91','wood',['basic','living']],
  ['sofa','ソファ',1800,850,820,'#7d918a','fabric',['basic','living']],
  ['bed','ベッド',1400,2000,500,'#8c9e99','fabric',['basic']],
  ['bookshelf','本棚',800,350,1800,'#a87954','wood',['basic','storage']],
  ['cabinet','キャビネット',900,450,1100,'#ad8a6b','wood',['basic','storage']],
  ['rug','ラグ・マット',1600,1200,12,'#b7a384','fabric',['basic','living']],
  ['loftBed','ロフトベッド',2100,1000,2000,'#a87954','wood',['basic']],
  ['diningTable','ダイニング机',1400,800,720,'#bd9872','wood',['living']],
  ['lowTable','ローテーブル',900,500,380,'#b99874','wood',['living']],
  ['armchair','一人掛け椅子',800,820,870,'#a79b87','fabric',['living']],
  ['tvStand','テレビ台',1200,420,460,'#ad9679','wood',['living','storage']],
  ['wardrobe','ワードローブ',1000,600,1900,'#b5a48e','wood',['storage']],
  ['dresser','チェスト',800,450,950,'#c2aa8d','wood',['storage']],
  ['refrigerator','冷蔵庫',650,700,1700,'#c2cacf','metal',['appliance']],
  ['washingMachine','洗濯機',620,650,1000,'#e0dfd7','metal',['appliance']],
  ['floorLamp','フロアライト',350,350,1500,'#d5bfa5','other',['appliance']],
  ['television','テレビ',1050,340,740,'#5a6668','metal',['appliance']],
].map(([type,label,widthMm,depthMm,heightMm,color,material,categories])=>({type,label,widthMm,depthMm,heightMm,color,material,categories}));
export function furnitureInCategory(category){
 return furnitureCatalog.filter(item=>item.categories.includes(category));
}

// Representative dimensions (mm), not a particular manufacturer's specifications.
const sizes={
 sofa:[['two','2人掛け',1600,850,820],['three','3人掛け',2100,900,850],['four','4人掛け',2650,950,850],['left','L字・左カウチ',2450,1600,850],['right','L字・右カウチ',2450,1600,850]],
 bed:[['single','シングル',970,2000,500],['semi-double','セミダブル',1200,2000,500],['double','ダブル',1400,2000,500],['queen','クイーン',1600,2000,500],['king','キング',1800,2000,500]],
 desk:[['small','小',900,500,720],['medium','中',1200,600,720],['large','大',1600,750,720],['left','L字・左',1600,1400,720],['right','L字・右',1600,1400,720]],
 bookshelf:[['small','小',600,300,900],['medium','中',800,350,1800],['large','大',1200,400,1900],['left','L字・左',1500,1000,1800],['right','L字・右',1500,1000,1800]],
 cabinet:[['small','小',600,350,800],['medium','中',900,450,1100],['large','大',1500,500,1200]],
 wardrobe:[['small','小',800,550,1800],['medium','中',1000,600,1900],['large','大',1600,650,2000]],
 dresser:[['small','小',600,400,750],['medium','中',800,450,950],['large','大',1200,500,1000]],
 diningTable:[['small','2人用',800,800,720],['medium','4人用',1400,800,720],['large','6人用',1800,900,720]],
 lowTable:[['small','小',600,400,350],['medium','中',900,500,380],['large','大',1200,650,400]],
 chair:[['small','小',450,480,780],['medium','中',500,550,850],['large','大',600,600,900]],
 tvStand:[['small','小',900,380,450],['medium','中',1200,420,460],['large','大',1800,450,460]],
};
export function furnitureVariants(type){
 return (sizes[type]||[]).map(([id,label,widthMm,depthMm,heightMm])=>({id,key:type+':'+id,label,dimensions:{widthMm,depthMm,heightMm}}));
}
export const variantForSlot=slot=>furnitureVariants(slot.type).find(v=>v.key===slot.modelKey);
export function furnitureLabel(slot){
 const base=furnitureCatalog.find(v=>v.type===slot.type)?.label||slot.type,variant=variantForSlot(slot);
 return variant?base+' · '+variant.label:base;
}
export function cornerSections(slot){
 const variant=variantForSlot(slot),d=slot.dimensions;
 if(!['left','right'].includes(variant?.id)||!d||![d.widthMm,d.depthMm,d.heightMm].every(n=>Number.isFinite(n)&&n>0))return [];
 // Left/right as seen facing the furniture from its front (+Z).
 const side=variant.id==='left'?-1:1,w=d.widthMm,dep=d.depthMm,mainDepth=Math.round(dep*(slot.type==='sofa'?.55:.43)),returnWidth=Math.round(w*(slot.type==='bookshelf'?.30:.37));
 return [
  {id:'corner-main',x:0,z:(mainDepth-dep)/2,widthMm:w,depthMm:mainDepth,heightMm:d.heightMm},
  {id:'corner-return',x:side*(w-returnWidth)/2,z:mainDepth/2,widthMm:returnWidth,depthMm:dep-mainDepth,heightMm:d.heightMm}
 ];
}
export function sofaSleepSurface(slot){
 if(slot?.type!=='sofa')return null;
 const d=slot.dimensions,main=cornerSections(slot)[0]||{x:0,z:0,...d};
 if(![main.widthMm,main.depthMm,main.heightMm].every(n=>Number.isFinite(n)&&n>0))return null;
 const arm=Math.min(120,main.widthMm*.13),a=(slot.pose.yawMilliDeg||0)*Math.PI/180000;
 const x=main.x,z=main.z+main.depthMm*.07;
 return {xMm:slot.pose.xMm+x*Math.cos(a)+z*Math.sin(a),zMm:slot.pose.zMm-x*Math.sin(a)+z*Math.cos(a),widthMm:main.widthMm-2*arm,depthMm:main.depthMm*.76,supportY:Math.round(main.heightMm*.56)};
}

// Keep one swatch per color even when the catalog's default matches a named swatch.
export function uniqueSwatches(defaultColor, palette){
 const seen=new Set();
 return [['標準色',defaultColor],...palette].filter(([,color])=>{
  const key=color.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;
 });
}
// A television may be centered on a compatible TV stand; its base and orientation
// are derived from the stand's current geometry. This is not a load rating.
export function tvStandFits(tv,stand){
 return tv?.type==='television'&&stand?.type==='tvStand'&&
  [tv.dimensions?.widthMm,tv.dimensions?.depthMm,stand.dimensions?.widthMm,stand.dimensions?.depthMm,stand.dimensions?.heightMm].every(v=>Number.isFinite(v)&&v>0)&&
  tv.dimensions.widthMm*.68<=stand.dimensions.widthMm&&tv.dimensions.depthMm<=stand.dimensions.depthMm;
}
export function tvStandAt(layout,tv,point){
 return (layout?.slots||[]).filter(s=>tvStandFits(tv,s)&&!(layout.slots||[]).some(o=>o.id!==tv.id&&o.supportSlotId===s.id)).filter(s=>{
  const a=(s.pose.yawMilliDeg||0)*Math.PI/180000,c=Math.cos(a),n=Math.sin(a),dx=point.xMm-s.pose.xMm,dz=point.zMm-s.pose.zMm;
  return Math.abs(dx*c-dz*n)<=s.dimensions.widthMm/2&&Math.abs(dx*n+dz*c)<=s.dimensions.depthMm/2;
 }).sort((a,b)=>Math.hypot(a.pose.xMm-point.xMm,a.pose.zMm-point.zMm)-Math.hypot(b.pose.xMm-point.xMm,b.pose.zMm-point.zMm))[0]||null;
}
export function attachTelevision(layout,tv,point){
 if(tv?.type!=='television')return;
 const stand=tvStandAt(layout,tv,point);
 if(stand)tv.supportSlotId=stand.id;
 else {delete tv.supportSlotId;tv.pose.yMm=0;}
 syncTelevisionSupports(layout);
}
export function syncTelevisionSupports(layout){
 for(const tv of layout?.slots||[]){
  if(tv.type!=='television'||!tv.supportSlotId)continue;
  const stand=layout.slots.find(s=>s.id===tv.supportSlotId);
  if(!tvStandFits(tv,stand)){delete tv.supportSlotId;tv.pose.yMm=0;continue;}
  Object.assign(tv.pose,{xMm:stand.pose.xMm,zMm:stand.pose.zMm,yMm:(stand.pose.yMm||0)+stand.dimensions.heightMm,yawMilliDeg:stand.pose.yawMilliDeg||0});
 }
 return layout;
}
