import Image from "next/image";

export function BrandMark({size=40}:{size?:number}) {
  return <Image src="/brand/kanect-logo.png" alt="" loading="eager" width={size} height={size} sizes={`${size}px`} style={{display:"block",width:size,height:size,objectFit:"contain",flexShrink:0,backgroundColor:"#426b46",borderRadius:Math.round(size*0.24)}}/>;
}
