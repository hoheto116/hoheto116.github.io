// Read-only plan for walkthrough orientation. All geometry is the same world mm
// used for the collision checks; no persistent state or external resources.
export function walkMinimap(world,person,trail=[]){
  if(!person||world.vertices.length<3)return '';
  const pts=world.vertices, xs=pts.map(p=>p.xMm),zs=pts.map(p=>p.zMm);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
  const scale=Math.min(144/(maxX-minX||1),100/(maxZ-minZ||1));
  const pos=(x,z)=>[80+(x-(minX+maxX)/2)*scale,60-(z-(minZ+maxZ)/2)*scale];
  const xy=(x,z)=>pos(x,z).map(n=>n.toFixed(2)).join(',');
  const [x,y]=pos(person.xMm,person.zMm),a=person.yaw*180/Math.PI;
  const room=pts.map(p=>xy(p.xMm,p.zMm)).join(' ');
  const boxes=world.obstacles.map(b=>{
    const [cx,cy]=pos(b.xMm,b.zMm),w=b.widthMm*scale,d=b.depthMm*scale;
    return `<rect class="minimap-furniture" x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" transform="translate(${cx} ${cy}) rotate(${b.yaw*180/Math.PI})" rx="1" fill="#b5ae9b" stroke="#867e6d" stroke-width=".7"/>`;
  }).join('');
  const path=trail.length>1?`<polyline points="${trail.slice(-600).map(p=>xy(p.xMm,p.zMm)).join(' ')}" fill="none" stroke="#cf805f" stroke-width="1.4" stroke-dasharray="2 2"/>`:'';
  return `<svg class="walk-minimap-svg" viewBox="0 0 160 120" role="img" aria-label="2Dミニマップ・人物の位置と向き" data-map-x="${person.xMm}" data-map-z="${person.zMm}" data-map-yaw="${person.yaw}"><polygon points="${room}" fill="#f3f4e9" stroke="#6c8171" stroke-width="1.5"/>${boxes}${path}<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 0L-12 -22L12 -22Z" fill="#426d5d" opacity=".2"/><circle r="5.5" fill="#365b4c" stroke="#fffefa" stroke-width="1.5"/><path d="M0 -9L-4 -3H4Z" fill="#365b4c"/></g><text x="151" y="11" text-anchor="end" font-size="9" fill="#567367">N↑</text></svg>`;
}
