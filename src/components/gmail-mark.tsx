import Image from "next/image";

// Original Gmail product icon downloaded from Google's gstatic brand assets.
export function GmailMark({size=28}:{size?:number}) {
  return <Image src="/brand/gmail-official.png" alt="" width={size} height={size} loading="eager" unoptimized style={{display:"block",width:size,height:size,objectFit:"contain",flexShrink:0}}/>;
}
