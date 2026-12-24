// Summarize measured local simulation ticks; no real-world time or safety claims.
export function summarizeHousehold(session,progress={}){
 const people=session.metrics.map(m=>({id:m.id,distanceMm:m.distanceMm,blockedTicks:m.blockedTicks,personBlockedTicks:m.personBlockedTicks,status:progress[m.id]?.status??session.routes?.[m.id]?.status??'unassigned'}));
 const hotspots=Object.entries(session.cells).map(([cell,personTicks])=>{const [x,z]=cell.split(',').map(Number);return {xMm:x*500,zMm:z*500,personTicks};}).sort((a,b)=>b.personTicks-a.personTicks||a.xMm-b.xMm||a.zMm-b.zMm);
 const conflictHotspots=Object.entries(session.conflictCells??{}).map(([cell,personTicks])=>{const [x,z]=cell.split(',').map(Number);return {xMm:x*500,zMm:z*500,personTicks};}).sort((a,b)=>b.personTicks-a.personTicks||a.xMm-b.xMm||a.zMm-b.zMm);
 return {conflictHotspots,ticks:session.state.tick,people,totalDistanceMm:people.reduce((s,p)=>s+p.distanceMm,0),blockedPersonTicks:people.reduce((s,p)=>s+p.blockedTicks,0),personConflictTicks:people.reduce((s,p)=>s+p.personBlockedTicks,0),completed:people.filter(p=>['complete','arrived'].includes(p.status)).length,failed:people.filter(p=>['failed','blocked','unreachable','limit','stalled'].includes(p.status)).length,hotspots};
}
