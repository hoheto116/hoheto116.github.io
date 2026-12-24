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
  ['television','テレビ（床置き）',1050,340,740,'#5a6668','metal',['appliance']],
].map(([type,label,widthMm,depthMm,heightMm,color,material,categories])=>({type,label,widthMm,depthMm,heightMm,color,material,categories}));
export function furnitureInCategory(category){
 return furnitureCatalog.filter(item=>item.categories.includes(category));
}
