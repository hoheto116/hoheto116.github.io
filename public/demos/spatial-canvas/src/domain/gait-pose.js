// Pure pose calculation. Angles in radians; no rendering dependency.
export function gaitPose(heightMm,distanceMm,moving){
  if(!Number.isFinite(heightMm)||heightMm<=0||!Number.isFinite(distanceMm)||distanceMm<0)throw new RangeError('Invalid gait input');
  const cycle=heightMm*.72,phase=distanceMm/cycle*2*Math.PI;
  return [-1,1].map(side=>{const p=phase+(side===1?Math.PI:0),s=Math.sin(p);return {side,hip:moving?.24*s:0,knee:moving?-.32*Math.max(0,-s):0,shoulder:moving?-.18*s:0,elbow:moving?-.10-.08*Math.max(0,s):0};});
}
