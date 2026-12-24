// Reviewed, first-party placement registry. No ad SDKs, pixels, affiliate IDs or redirects.
// Ordinary links stay available independently of the future paid-placement switch.
import {furnitureCatalog,variantForSlot} from './furniture-catalog.js';
export const PROMOTION_PLACEMENTS=Object.freeze({
 plans:Object.freeze({kind:'property',providers:['suumo','homes']}),
 'new-plan':Object.freeze({kind:'property',providers:['suumo','homes']}),
 products:Object.freeze({kind:'furniture',providers:['rakuten','amazon']}),
 'walk-products':Object.freeze({kind:'furniture',providers:['rakuten','amazon']}),
});
const providers=Object.freeze({
 suumo:{label:'SUUMO',host:'suumo.jp',url:()=> 'https://suumo.jp/'},
 homes:{label:"LIFULL HOME’S",host:'www.homes.co.jp',url:()=> 'https://www.homes.co.jp/'},
 rakuten:{label:'楽天市場',host:'search.rakuten.co.jp',url:q=>'https://search.rakuten.co.jp/search/mall/'+encodeURIComponent(q)+'/'},
 amazon:{label:'Amazon',host:'www.amazon.co.jp',url:q=>'https://www.amazon.co.jp/s?k='+encodeURIComponent(q)},
});
export function safeExternalUrl(value){
 try{
  const url=new URL(value);
  return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&!url.hostname.endsWith('.invalid')?url.href:null;
 }catch{return null;}
}
export function furnitureSearchTerm(slot){
 const base=furnitureCatalog.find(item=>item.type===slot?.type);
 if(!base)return '';
 const variant=variantForSlot(slot),width=slot.dimensions?.widthMm;
 const size=typeof width==='number'&&Number.isFinite(width)&&width>=100&&width<=12000?' 幅'+Math.round(width/10)+'cm':'';
 // Only catalog-controlled text and bounded approximate width leave the device on a click.
 return base.label+(variant?' '+variant.label:'')+size;
}
export function promotionLinks(placement,slot){
 if(!Object.hasOwn(PROMOTION_PLACEMENTS,placement))return [];
 const config=PROMOTION_PLACEMENTS[placement];
 if(!config)return [];
 const query=config.kind==='furniture'?furnitureSearchTerm(slot):'';
 if(config.kind==='furniture'&&!query)return [];
 return config.providers.flatMap(id=>{
  const p=providers[id],url=new URL(p.url(query));
  if(url.protocol!=='https:'||url.hostname!==p.host||url.username||url.password)return [];
  return [{id,label:p.label,url:url.href,paid:false}];
 });
}
// Anonymous in-memory diagnostic only. No cookie, storage, timestamps, IDs, queries,
// coordinates, network access, or event stream. "Seen" means at most once per tab load,
// not reportable/billable impressions. Link activations are not purchases.
export function createPromotionDiagnostics(){
 const seen=new Set(),clicks=new Map();
 return {
  seen(placement){if(Object.hasOwn(PROMOTION_PLACEMENTS,placement))seen.add(placement);},
  click(placement,provider){
   if(!Object.hasOwn(PROMOTION_PLACEMENTS,placement)||!PROMOTION_PLACEMENTS[placement].providers.includes(provider))return;
   seen.add(placement);const key=placement+':'+provider;clicks.set(key,(clicks.get(key)||0)+1);
  },
  snapshot(){return {schemaVersion:1,scope:'current-page-load',placements:Object.keys(PROMOTION_PLACEMENTS).map(placement=>({placement,seen:seen.has(placement),linkActivations:PROMOTION_PLACEMENTS[placement].providers.map(provider=>({provider,count:clicks.get(placement+':'+provider)||0}))}))};}
 };
}
